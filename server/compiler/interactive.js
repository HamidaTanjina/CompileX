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
        const maxOutput = 1024 * 1024;
        let outputLimitReached = false;

        const timer = setTimeout(() => {
            timedOut = true;
            child.kill();
        }, 15000);

        function collectCompilationOutput(target, data) {
            if (outputLimitReached) return;

            const chunk = data.toString();
            const remaining = maxOutput - stdout.length - stderr.length;

            if (remaining <= 0) {
                outputLimitReached = true;
                child.kill();
                return;
            }

            target.value += chunk.slice(0, remaining);

            if (chunk.length > remaining) {
                outputLimitReached = true;
                child.kill();
            }
        }

        const stdoutBuffer = { value: "" };
        const stderrBuffer = { value: "" };

        child.stdout.on("data", data => {
            collectCompilationOutput(stdoutBuffer, data);
            stdout = stdoutBuffer.value;
        });

        child.stderr.on("data", data => {
            collectCompilationOutput(stderrBuffer, data);
            stderr = stderrBuffer.value;
        });

        child.on("error", error => {
            clearTimeout(timer);
            reject(error);
        });

        child.on("close", code => {
            clearTimeout(timer);
            resolve({ code, stdout, stderr, timedOut, outputLimitReached });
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

        if (compilation.timedOut || compilation.outputLimitReached || compilation.code !== 0) {
            await fs.rm(directory, { recursive: true, force: true });

            return {
                success: false,
                stage: "compilation",
                output: compilation.timedOut
                    ? "Compilation timed out."
                    : compilation.outputLimitReached
                        ? "Compilation output limit reached (1 MB)."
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
            executionTimer: null,
            shuttingDown: false
        };

        sessions.set(sessionId, session);

        let outputLimitReached = false;

        function appendOutput(data) {
            if (outputLimitReached) return;

            const chunk = data.toString();
            const maxOutput = 1024 * 1024;
            const remaining = maxOutput - session.output.length;

            if (chunk.length <= remaining) {
                session.output += chunk;
                return;
            }

            session.output += chunk.slice(0, Math.max(0, remaining));
            session.output += "\nOutput limit reached. Program stopped.\n";

            outputLimitReached = true;
            child.kill();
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
           session.status = "completed";
           session.exitCode = code;
           session.success = code === 0;

            clearTimeout(session.executionTimer);

            if (!session.output.trim()) {
                session.output = code === 0
                    ? "Program executed successfully (no output)."
                    : `Program exited with code ${code}.`;
            }

            if (!session.shuttingDown) {
                session.cleanupTimer = setTimeout(async () => {
                    sessions.delete(sessionId);
                    await fs.rm(directory, {
                        recursive: true,
                        force: true
                    });
                }, 120000);
            }
        });

        return {
    success: true,
    stage: "execution",
    sessionId,
    output: "Program started. Enter input below if required.",
    warnings: compilation.stderr.trim()
        ? [compilation.stderr.trim()]
        : []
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
    stopInteractiveExecution,
    cleanupInteractiveSessions
};

async function cleanupInteractiveSessions() {
    const activeSessions = Array.from(sessions.values());

    sessions.clear();

    await Promise.all(activeSessions.map(async session => {
        session.shuttingDown = true;

        clearTimeout(session.cleanupTimer);
        clearTimeout(session.executionTimer);

        if (session.running && session.child) {
            await new Promise(resolve => {
                const timer = setTimeout(resolve, 3000);

                session.child.once("close", () => {
                    clearTimeout(timer);
                    resolve();
                });

                session.child.kill();
            });
        }

        await fs.rm(session.directory, {
            recursive: true,
            force: true,
            maxRetries: 5,
            retryDelay: 200
        });
    }));
}
