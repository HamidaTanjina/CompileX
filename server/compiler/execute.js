
const { spawn } = require("child_process");
const fs = require("fs/promises");
const os = require("os");
const path = require("path");

function runProcess(command, args, options = {}) {
    return new Promise((resolve, reject) => {
        const child = spawn(command, args, {
            cwd: options.cwd,
            windowsHide: true,
            shell: false
        });

        let stdout = "";
        let stderr = "";
        let finished = false;
        let timedOut = false;

        const maxOutput = 1024 * 1024;

        const timer = setTimeout(() => {
            timedOut = true;
            child.kill();
        }, options.timeout || 10000);

        function finish(result) {
            if (finished) return;
            finished = true;
            clearTimeout(timer);
            resolve(result);
        }

        child.stdout.on("data", data => {
            stdout += data.toString();

            if (stdout.length + stderr.length > maxOutput) {
                child.kill();
            }
        });

        child.stderr.on("data", data => {
            stderr += data.toString();

            if (stdout.length + stderr.length > maxOutput) {
                child.kill();
            }
        });

        child.on("error", error => {
            if (finished) return;
            finished = true;
            clearTimeout(timer);
            reject(error);
        });

        child.on("close", (code, signal) => {
            finish({
                code,
                signal,
                stdout,
                stderr,
                timedOut
            });
        });

        if (options.input) {
            child.stdin.write(options.input);
        }

        child.stdin.end();
    });
}

async function executeCode(language, sourceCode, input = "") {
    const directory = await fs.mkdtemp(
        path.join(os.tmpdir(), "compilex-")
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
                "-std=c11",
                "-O0",
                "-Wall",
                sourceFile,
                "-o",
                executable
            ];

            runCommand = executable;
            runArgs = [];
        }

        else if (language === "cpp") {
            sourceFile = path.join(directory, "main.cpp");
            executable = path.join(directory, "main.exe");

            compileCommand = "g++";
            compileArgs = [
                "-std=c++17",
                "-O0",
                "-Wall",
                sourceFile,
                "-o",
                executable
            ];

            runCommand = executable;
            runArgs = [];
        }

        else if (language === "java") {
            sourceFile = path.join(directory, "Main.java");

            compileCommand = "javac";
            compileArgs = [
                "-encoding",
                "UTF-8",
                sourceFile
            ];

            runCommand = "java";
            runArgs = [
                "-cp",
                directory,
                "Main"
            ];
        }

        else {
            throw new Error("Unsupported programming language.");
        }

        await fs.writeFile(sourceFile, sourceCode, "utf8");

        // Step 1: Compile
        const compilation = await runProcess(
            compileCommand,
            compileArgs,
            {
                cwd: directory,
                timeout: 15000
            }
        );

        if (compilation.timedOut) {
            return {
                success: false,
                stage: "compilation",
                output: "Compilation timed out."
            };
        }

        if (compilation.code !== 0) {
            return {
                success: false,
                stage: "compilation",
                output: compilation.stderr || compilation.stdout ||
                    "Compilation failed."
            };
        }

        // Step 2: Execute
        const execution = await runProcess(
            runCommand,
            runArgs,
            {
                cwd: directory,
                input,
                timeout: 5000
            }
        );

        if (execution.timedOut) {
            return {
                success: false,
                stage: "execution",
                output: "Execution timed out. Your program may contain an infinite loop."
            };
        }

        const result = [
            execution.stdout,
            execution.stderr
        ].filter(Boolean).join("\n");

        return {
            success: execution.code === 0,
            stage: "execution",
            output: result || (
                execution.code === 0
                    ? "Program executed successfully (no output)."
                    : `Program exited with code ${execution.code}.`
            )
        };

    } finally {
        await fs.rm(directory, {
            recursive: true,
            force: true
        });
    }
}

module.exports = { executeCode };
