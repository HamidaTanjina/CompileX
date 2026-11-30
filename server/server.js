const { parseSyntax } = require("./analyzers/parser");
const express = require("express");
const path = require("path");

const { executeCode } = require("./compiler/execute");
const {
    startInteractiveExecution,
    getInteractiveOutput,
    sendInteractiveInput,
    stopInteractiveExecution
} = require("./compiler/interactive");
const { tokenize } = require("./analyzers/lexer");
const { generateSymbolTable } = require("./analyzers/symbolTable");
const { analyzeSemantics } = require("./analyzers/semantic");
const { generateIntermediateCode } = require("./analyzers/intermediate");

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json({ limit: "1mb" }));
app.use(express.static(path.join(__dirname, "../public")));

// Backend health check
app.get("/api/health", (req, res) => {
    res.json({
        success: true,
        message: "CompileX backend is running"
    });
});

// Execute C, C++ or Java code
app.post("/api/run", async (req, res) => {
    try {
        const { language, code, input = "" } = req.body;

        if (!["c", "cpp", "java"].includes(language)) {
            return res.status(400).json({
                success: false,
                output: "Invalid programming language."
            });
        }

        if (typeof code !== "string" || !code.trim()) {
            return res.status(400).json({
                success: false,
                output: "Please enter some code."
            });
        }

        if (code.length > 50000) {
            return res.status(400).json({
                success: false,
                output: "Code is too large. Maximum size is 50 KB."
            });
        }

        if (typeof input !== "string" || input.length > 20000) {
            return res.status(400).json({
                success: false,
                output: "Input is invalid or too large."
            });
        }

        const result = await executeCode(language, code, input);

        res.json(result);

    } catch (error) {
        console.error("Compiler error:", error);

        res.status(500).json({
            success: false,
            output: error.code === "ENOENT"
                ? "Compiler not found. Check GCC, G++ and JDK installation."
                : "Internal compiler error: " + error.message
        });
    }
});

// Start an interactive program
app.post("/api/run/start", async (req, res) => {
    try {
        const { language, code } = req.body;

        if (!["c", "cpp", "java"].includes(language)) {
            return res.status(400).json({
                success: false,
                output: "Invalid programming language."
            });
        }

        if (typeof code !== "string" || !code.trim()) {
            return res.status(400).json({
                success: false,
                output: "Please enter some code."
            });
        }

        if (code.length > 50000) {
            return res.status(400).json({
                success: false,
                output: "Code is too large. Maximum size is 50 KB."
            });
        }

        const result = await startInteractiveExecution(language, code);
        res.json(result);

    } catch (error) {
        console.error("Interactive start error:", error);

        res.status(500).json({
            success: false,
            output: error.code === "ENOENT"
                ? "Compiler not found. Check GCC, G++ and JDK installation."
                : "Execution error: " + error.message
        });
    }
});

// Get live program output
app.get("/api/run/:id/output", (req, res) => {
    const requestedOffset = Number.parseInt(req.query.offset, 10);
    const offset = Number.isFinite(requestedOffset) && requestedOffset >= 0
        ? requestedOffset
        : 0;

    const result = getInteractiveOutput(req.params.id, offset);

    if (!result) {
        return res.status(404).json({
            success: false,
            message: "Execution session not found."
        });
    }

    res.json(result);
});

// Send input to a running program
app.post("/api/run/:id/input", (req, res) => {
    const { input } = req.body;

    if (typeof input !== "string" || input.length > 20000) {
        return res.status(400).json({
            success: false,
            message: "Input is invalid or too large."
        });
    }

    const accepted = sendInteractiveInput(req.params.id, input);

    if (!accepted) {
        return res.status(400).json({
            success: false,
            message: "Program is not running or cannot receive input."
        });
    }

    res.json({
        success: true,
        message: "Input sent."
    });
});

// Stop a running program
app.delete("/api/run/:id", (req, res) => {
    const stopped = stopInteractiveExecution(req.params.id);

    res.json({
        success: stopped,
        message: stopped
            ? "Program stopped."
            : "Program is not running."
    });
});
app.post("/api/analyze", (req, res) => {
    try {
        const { language, code } = req.body;

        if (!["c", "cpp", "java"].includes(language)) {
            return res.status(400).json({
                success: false,
                message: "Unsupported language."
            });
        }

        if (typeof code !== "string" || !code.trim()) {
            return res.status(400).json({
                success: false,
                message: "Please provide source code."
            });
        }

        if (code.length > 50000) {
            return res.status(400).json({
                success: false,
                message: "Code is too large."
            });
        }

        // Phase 1: Lexical Analysis
        const lexical = tokenize(code, language);

        // Do not parse invalid token streams.
        if (!lexical.success) {
            return res.json({
                success: false,
                lexical,
                syntax: {
                    success: false,
                    message: "Syntax analysis skipped because lexical errors were found.",
                    errors: [],
                    totalErrors: 0
                }
            });
        }
// Phase 2: Syntax Analysis
const syntax = parseSyntax(lexical.tokens, language);

// Phase 3: AST Generation
const ast = syntax.ast;

// Phase 4: Symbol Table Generation
const symbolTable = syntax.success
    ? generateSymbolTable(ast)
    : {
        success: false,
        symbols: [],
        totalSymbols: 0,
        scopes: 0
    };

// Phase 5: Semantic Analysis
const semantic = syntax.success
    ? analyzeSemantics(ast, symbolTable, language)
    : {
        success: false,
        message: "Semantic analysis skipped because syntax errors were found.",
        errors: [],
        totalErrors: 0
    };

const intermediateCode = syntax.success && semantic.success
    ? generateIntermediateCode(ast, language)
    : {
        success: false,
        language,
        instructions: [],
        code: "",
        totalInstructions: 0,
        message: "Intermediate code generation skipped because syntax or semantic errors were found."
    };

// Phase 6: Intermediate Code Generation
res.json({
    success: lexical.success && syntax.success,
    lexical,
    syntax,
    ast,
    symbolTable,
    semantic,
    intermediateCode
});
    } catch (error) {
        console.error("Analysis error:", error);

        res.status(500).json({
            success: false,
            message: "Analysis failed: " + error.message
        });
    }
});
// Keep server local to this computer
app.listen(PORT, "0.0.0.0", () => {
    console.log(`CompileX running at http://127.0.0.1:${PORT}`);
});
