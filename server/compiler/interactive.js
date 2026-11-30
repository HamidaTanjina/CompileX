const { spawn } = require("child_process");
const fs = require("fs/promises");
const os = require("os");
const path = require("path");
const crypto = require("crypto");

const sessions = new Map();

function runCompilation(command, args, cwd) {
    return new Promise((resolve, reject) => {
        const child = spawn(command, args, {
            cwd,
            windowsHide: true,
            shell: false
        });

        let stdout = "";
        let stderr = "";
        let timedOut = false;

        const timer = setTimeout(() => {
            timedOut = true;
            child.kill();
        }, 15000);

        child.stdout.on("data", data => {
            stdout += data.toString();
        });

        child.stderr.on("data", data => {
            stderr += data.toString();
        });

        child.on("error", error => {
            clearTimeout(timer);
            reject(error);
        });

        child.on("close", code => {
            clearTimeout(timer);
            resolve({ code, stdout, stderr, timedOut });
        });
    });
}

async function startInteractiveExecution(language, sourceCode) {
    const directory = await fs.mkdtemp(
        path.join(os.tmpdir(), "compilex-interactive-")
    );

    try {
        let sourceFile;
        let executable;
        let compileCommand;
        let compileArgs;
        let runCommand;
        let runArgs;

        if (language === "c") {
            sourceFile = path.join(directory, "main.c");
            executable = path.join(directory, "main.exe");

            compileCommand = "gcc";
            compileArgs = [
                "-std=c11", "-O0", "-Wall",
                sourceFile, "-o", executable
            ];

            runCommand = executable;
            runArgs = [];
        }
        else if (language === "cpp") {
            sourceFile = path.join(directory, "main.cpp");
            executable = path.join(directory, "main.exe");

            compileCommand = "g++";
            compileArgs = [
                "-std=c++17", "-O0", "-Wall",
                sourceFile, "-o", executable
            ];

            runCommand = executable;
            runArgs = [];
        }
        else if (language === "java") {
            sourceFile = path.join(directory, "Main.java");

            compileCommand = "javac";
            compileArgs = [
                "-encoding", "UTF-8", sourceFile
            ];

            runCommand = "java";
            runArgs = ["-cp", directory, "Main"];
        }
        else {
            throw new Error("Unsupported programming language.");
        }

        await fs.writeFile(sourceFile, sourceCode, "utf8");

        const compilation = await runCompilation(
            compileCommand,
            compileArgs,
            directory
        );

        if (compilation.timedOut || compilation.code !== 0) {
            await fs.rm(directory, { recursive: true, force: true });

            return {
                success: false,
                stage: "compilation",
                output: compilation.timedOut
                    ? "Compilation timed out."
                    : compilation.stderr || compilation.stdout || "Compilation failed."
            };
        }

        const child = spawn(runCommand, runArgs, {
            cwd: directory,
            windowsHide: true,
            shell: false
        });

        const sessionId = crypto.randomUUID();

        const session = {
            id: sessionId,
            child,
            directory,
            output: "",
            running: true,
            success: null,
            exitCode: null,
            stage: "execution",
            cleanupTimer: null,
            executionTimer: null
        };

        sessions.set(sessionId, session);

        function appendOutput(data) {
            session.output += data.toString();

            if (session.output.length > 1024 * 1024) {
                session.output = session.output.slice(-1024 * 1024);
                session.output += "\nOutput limit reached. Program stopped.\n";
                child.kill();
            }
        }

        child.stdout.on("data", appendOutput);
        child.stderr.on("data", appendOutput);

        session.executionTimer = setTimeout(() => {
            if (session.running) {
                session.output += "\nExecution timed out after 30 seconds.\n";
                child.kill();
            }
        }, 30000);

        child.on("error", error => {
            session.output += "\nExecution error: " + error.message;
            session.running = false;
            session.success = false;
            clearTimeout(session.executionTimer);
        });

        child.on("close", code => {
            session.running = false;
            session.exitCode = code;
            session.success = code === 0;

            clearTimeout(session.executionTimer);

            if (!session.output.trim()) {
                session.output = code === 0
                    ? "Program executed successfully (no output)."
                    : `Program exited with code ${code}.`;
            }

            session.cleanupTimer = setTimeout(async () => {
                sessions.delete(sessionId);
                await fs.rm(directory, {
                    recursive: true,
                    force: true
                });
            }, 120000);
        });

        return {
            success: true,
            stage: "execution",
            sessionId,
            output: "Program started. Enter input below if required."
        };

    } catch (error) {
        await fs.rm(directory, {
            recursive: true,
            force: true
        });

        throw error;
    }
}

function getInteractiveOutput(sessionId, offset = 0) {
    const session = sessions.get(sessionId);

    if (!session) {
        return null;
    }

    const safeOffset = Math.max(0, Number(offset) || 0);

    return {
        success: session.success,
        stage: session.stage,
        output: session.output.slice(safeOffset),
        nextOffset: session.output.length,
        running: session.running,
        exitCode: session.exitCode
    };
}

function sendInteractiveInput(sessionId, input) {
    const session = sessions.get(sessionId);

    if (!session || !session.running) {
        return false;
    }

    if (typeof input !== "string" || input.length > 20000) {
        return false;
    }

    try {
        session.child.stdin.write(input);
        return true;
    } catch {
        return false;
    }
}
function stopInteractiveExecution(sessionId) {
    const session = sessions.get(sessionId);

    if (!session || !session.running) {
        return false;
    }

    session.child.kill();
    return true;
}

module.exports = {
    startInteractiveExecution,
    getInteractiveOutput,
    sendInteractiveInput,
    stopInteractiveExecution
};
