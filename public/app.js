"use strict";

// ==========================================
// COMPILEX - FRONTEND APPLICATION
// ==========================================

const languageSelect = document.getElementById("language");
const fileName = document.getElementById("fileName");
const output = document.getElementById("output");
const runBtn = document.getElementById("runBtn");
const clearBtn = document.getElementById("clearBtn");
const saveBtn = document.getElementById("saveBtn");
const copyBtn = document.getElementById("copyBtn");


let editor = null;
let editorReady = false;

// ==========================================
// STARTER CODE
// ==========================================

const starterCode = {
    c: `#include <stdio.h>

int main() {
    int a = 10;
    int b = 20;
    int sum = a + b;

    printf("Sum = %d\\n", sum);

    return 0;
}`,
    cpp: `#include <iostream>
using namespace std;

int main() {
    int a = 10;
    int b = 20;
    int sum = a + b;

    cout << "Sum = " << sum << endl;

    return 0;
}`,
    java: `public class Main {
    public static void main(String[] args) {
        int a = 10;
        int b = 20;
        int sum = a + b;

        System.out.println("Sum = " + sum);
    }
}`
};

const fileNames = {
    c: "main.c",
    cpp: "main.cpp",
    java: "Main.java"
};

// ==========================================
// MONACO EDITOR
// ==========================================

require.config({
    paths: {
        vs: "https://cdnjs.cloudflare.com/ajax/libs/monaco-editor/0.52.2/min/vs"
    }
});

require(["vs/editor/editor.main"], function () {

    monaco.editor.defineTheme("cosmic-purple", {
        base: "vs-dark",
        inherit: true,
        rules: [],
        colors: {
            "editor.background": "#0e102d",
            "editor.foreground": "#f5edff",
            "editorLineNumber.foreground": "#8277a8",
            "editorLineNumber.activeForeground": "#d9bfff",
            "editor.lineHighlightBackground": "#201b46",
            "editor.selectionBackground": "#684c91",
            "editorCursor.foreground": "#d6b7ff",
            "editorIndentGuide.background": "#302650",
            "editorIndentGuide.activeBackground": "#7451a8"
        }
    });

    editor = monaco.editor.create(
        document.getElementById("editor"),
        {
            value: starterCode.c,
            language: "c",
            theme: "cosmic-purple",
            automaticLayout: true,
            fontSize: 14,
            fontFamily: "Consolas, monospace",
            minimap: {
                enabled: false
            },
            scrollBeyondLastLine: false,
            roundedSelection: false,
            cursorBlinking: "smooth",
            smoothScrolling: true,
            padding: {
                top: 15,
                bottom: 15
            }
        }
    );

    editorReady = true;
});

// ==========================================
// GENERAL HELPERS
// ==========================================

function setPhase(id, text) {
    const element = document.getElementById(id);

    if (element) {
        element.textContent = text;
    }
}

function setStatus(id, status, success = null) {
    const element = document.getElementById(id);

    if (!element) return;

    element.textContent = status;

    element.classList.remove(
        "status-success",
        "status-error",
        "status-pending"
    );

    if (success === true) {
        element.classList.add("status-success");
    } else if (success === false) {
        element.classList.add("status-error");
    } else {
        element.classList.add("status-pending");
    }
}

function setIntermediateStatus(status, success = null) {
    const element = document.querySelectorAll(
        ".phase-heading small"
    )[5];

    if (!element) return;

    element.textContent = status;

    element.classList.remove(
        "status-success",
        "status-error",
        "status-pending"
    );

    if (success === true) {
        element.classList.add("status-success");
    } else if (success === false) {
        element.classList.add("status-error");
    }
}

function formatErrors(errors) {
    if (!Array.isArray(errors) || errors.length === 0) {
        return "No errors found.";
    }

    return errors.map((error, index) => {
        const location = error.line != null
            ? `Line ${error.line}` +
              (error.column != null
                  ? `, Column ${error.column}`
                  : "")
            : "Location unavailable";

        return (
            `${index + 1}. [${error.type || "Error"}] ` +
            `${location}\n` +
            `   ${error.message || "Unknown error"}`
        );
    }).join("\n\n");
}

// ==========================================
// RESET PHASES
// ==========================================

function resetPhases() {
    const phases = [
        ["lexicalResult", "lexicalStatus"],
        ["syntaxResult", "syntaxStatus"],
        ["astResult", "astStatus"],
        ["symbolResult", "symbolStatus"],
        ["semanticResult", "semanticStatus"]
    ];

    phases.forEach(([resultId, statusId]) => {
        setPhase(resultId, "Waiting for code...");
        setStatus(statusId, "Waiting for code...");
    });

    setPhase(
        "intermediateResult",
        "Waiting for code..."
    );

    setIntermediateStatus("Three-Address Code (TAC)");
}

// ==========================================
// PHASE 1 - LEXICAL ANALYSIS
// ==========================================

function renderLexical(lexical, language) {
    if (!lexical) {
        setPhase("lexicalResult", "Lexical analysis was not completed.");
        setStatus("lexicalStatus", "Not completed", false);
        return;
    }

    setStatus(
        "lexicalStatus",
        lexical.success ? "Analysis successful" : "Errors found",
        lexical.success
    );

    let report = "";

    report += "LEXICAL ANALYSIS REPORT\n";
    report += "================================\n";
    report += `Language: ${language.toUpperCase()}\n`;
    report += `Status: ${lexical.success ? "SUCCESS" : "FAILED"}\n`;
    report += `Total tokens: ${lexical.totalTokens ?? 0}\n`;
    report += `Total errors: ${lexical.totalErrors ?? 0}\n\n`;

    report += "TOKEN TABLE\n";
    report += "--------------------------------\n";
    report += "No. | Type | Value | Line | Column\n";
    report += "--------------------------------\n";

    (lexical.tokens || []).forEach((token, index) => {
        report +=
            `${index + 1} | ${token.type} | ` +
            `${JSON.stringify(token.value)} | ` +
            `${token.line ?? "-"} | ` +
            `${token.column ?? "-"}\n`;
    });

    report += "\nLEXICAL ERRORS\n";
    report += "--------------------------------\n";
    report += formatErrors(lexical.errors);

    setPhase("lexicalResult", report);
}

// ==========================================
// PHASE 2 - SYNTAX ANALYSIS
// ==========================================

function renderSyntax(syntax) {
    if (!syntax) {
        setPhase("syntaxResult", "Syntax analysis was not completed.");
        setStatus("syntaxStatus", "Not completed", false);
        return;
    }

    setStatus(
        "syntaxStatus",
        syntax.success ? "Syntax correct" : "Syntax errors found",
        syntax.success
    );

    let report = "";

    report += "SYNTAX ANALYSIS REPORT\n";
    report += "================================\n";
    report += `Status: ${syntax.success ? "SUCCESS" : "FAILED"}\n`;
    report += `Total errors: ${syntax.totalErrors ?? 0}\n\n`;

    report += "PARSER RESULT\n";
    report += "--------------------------------\n";

    report += syntax.success
        ? "The source code follows the supported grammar."
        : "The parser found syntax errors.";

    report += "\n\nSYNTAX ERRORS\n";
    report += "--------------------------------\n";
    report += formatErrors(syntax.errors);

    if (syntax.message) {
        report += "\n\n" + syntax.message;
    }

    setPhase("syntaxResult", report);
}

// ==========================================
// PHASE 3 - ABSTRACT SYNTAX TREE
// ==========================================

function renderAST(ast) {
    if (!ast) {
        setPhase(
            "astResult",
            "AST generation skipped because lexical or syntax analysis failed."
        );

        setStatus("astStatus", "Skipped", false);
        return;
    }

    setStatus("astStatus", "AST generated", true);

    let report = "";

    report += "ABSTRACT SYNTAX TREE\n";
    report += "================================\n";
    report += `Root node: ${ast.type || "Unknown"}\n`;
    report += `Language: ${(ast.language || "Unknown").toUpperCase()}\n`;
    report += `Top-level declarations: ${(ast.declarations || []).length}\n\n`;

    report += "AST STRUCTURE\n";
    report += "--------------------------------\n";
    report += JSON.stringify(ast, null, 4);

    setPhase("astResult", report);
}

// ==========================================
// PHASE 4 - SYMBOL TABLE
// ==========================================

function renderSymbolTable(symbolTable) {
    if (!symbolTable) {
        setPhase(
            "symbolResult",
            "Symbol table generation was not completed."
        );

        setStatus("symbolStatus", "Not completed", false);
        return;
    }

    setStatus(
        "symbolStatus",
        symbolTable.success
            ? "Symbol table generated"
            : "Symbol errors found",
        symbolTable.success
    );

    let report = "";

    report += "SYMBOL TABLE REPORT\n";
    report += "================================\n";
    report += `Status: ${symbolTable.success ? "SUCCESS" : "FAILED"}\n`;
    report += `Total symbols: ${symbolTable.totalSymbols ?? 0}\n`;
    report += `Total scopes: ${symbolTable.scopes ?? 0}\n`;
    report += `Total errors: ${symbolTable.totalErrors ?? 0}\n\n`;

    report += "SYMBOL DETAILS\n";
    report += "--------------------------------\n";

    const symbols = symbolTable.symbols || [];

    if (symbols.length === 0) {
        report += "No symbols found.\n";
    } else {
        report +=
            "Name | Data Type | Kind | Scope | Scope Name | Line | Column\n";

        report +=
            "----------------------------------------------------------------\n";

        symbols.forEach(symbol => {
            report +=
                `${symbol.name} | ` +
                `${symbol.dataType} | ` +
                `${symbol.kind} | ` +
                `${symbol.scope} | ` +
                `${symbol.scopeName} | ` +
                `${symbol.line ?? "-"} | ` +
                `${symbol.column ?? "-"}\n`;
        });
    }

    report += "\nSYMBOL TABLE ERRORS\n";
    report += "--------------------------------\n";
    report += formatErrors(symbolTable.errors);

    setPhase("symbolResult", report);
}

// ==========================================
// PHASE 5 - SEMANTIC ANALYSIS
// ==========================================

function renderSemantic(semantic) {
    if (!semantic) {
        setPhase(
            "semanticResult",
            "Semantic analysis was not completed."
        );

        setStatus("semanticStatus", "Not completed", false);
        return;
    }

    setStatus(
        "semanticStatus",
        semantic.success ? "No semantic errors" : "Semantic errors found",
        semantic.success
    );

    let report = "";

    report += "SEMANTIC ANALYSIS REPORT\n";
    report += "================================\n";
    report += `Status: ${semantic.success ? "SUCCESS" : "FAILED"}\n`;
    report += `Total errors: ${semantic.totalErrors ?? 0}\n\n`;

    report += "SEMANTIC CHECKS\n";
    report += "--------------------------------\n";

    report += semantic.success
        ? "No semantic errors were found in the supported language subset."
        : "Semantic errors were detected.";

    report += "\n\nSEMANTIC ERRORS\n";
    report += "--------------------------------\n";
    report += formatErrors(semantic.errors);

    if (semantic.message) {
        report += "\n\n" + semantic.message;
    }

    setPhase("semanticResult", report);
}

// ==========================================
// PHASE 6 - INTERMEDIATE CODE GENERATION
// ==========================================

function renderIntermediate(intermediateCode) {
    if (!intermediateCode) {
        setPhase(
            "intermediateResult",
            "Intermediate code generation was not completed."
        );

        setIntermediateStatus("Not completed", false);
        return;
    }

    setIntermediateStatus(
        intermediateCode.success
            ? "TAC generated"
            : "Generation skipped or failed",
        intermediateCode.success
    );

    let report = "";

    report += "INTERMEDIATE CODE GENERATION\n";
    report += "================================\n";
    report += `Status: ${intermediateCode.success ? "SUCCESS" : "FAILED"}\n`;
    report += `Language: ${(intermediateCode.language || "").toUpperCase()}\n`;
    report += `Total instructions: ${intermediateCode.totalInstructions ?? 0}\n`;
    report += `Temporary variables: ${intermediateCode.totalTemporaries ?? 0}\n`;
    report += `Labels: ${intermediateCode.totalLabels ?? 0}\n\n`;

    report += "THREE ADDRESS CODE (TAC)\n";
    report += "--------------------------------\n";

    report += intermediateCode.code || "No intermediate code generated.";

    if (intermediateCode.message) {
        report += "\n\n" + intermediateCode.message;
    }

    setPhase("intermediateResult", report);
}

// ==========================================
// DISPLAY ALL SIX PHASES
// ==========================================

function renderAllPhases(result, language) {
    renderLexical(result.lexical, language);
    renderSyntax(result.syntax);
    renderAST(result.ast);
    renderSymbolTable(result.symbolTable);
    renderSemantic(result.semantic);
    renderIntermediate(result.intermediateCode);
}

// ==========================================
// OUTPUT DISPLAY
// ==========================================

function showOutput(text, type = "normal") {
    output.textContent = "";

    const result = document.createElement("div");
    result.textContent = text;

    if (type === "success") {
        result.className = "output-success";
    } else if (type === "error") {
        result.className = "output-error";
    } else {
        result.className = "output-program";
    }

    output.appendChild(result);
}

// ==========================================
// LANGUAGE CHANGE
// ==========================================

languageSelect.addEventListener("change", () => {
    const language = languageSelect.value;

    if (fileName) {
        fileName.textContent = fileNames[language];
    }

    if (editorReady && editor) {
        editor.setValue(starterCode[language]);

        monaco.editor.setModelLanguage(
            editor.getModel(),
            language
        );
    }

    resetPhases();

    showOutput(
        "Language changed. Click Run Code to execute."
    );
});

// ==========================================
// CLEAR EDITOR
// ==========================================

clearBtn.addEventListener("click", () => {
    if (!editorReady || !editor) return;

    editor.setValue("");

    resetPhases();

    showOutput("Editor cleared. Write your code and click Run Code.");
});

// ==========================================
// SAVE SOURCE CODE
// ==========================================

saveBtn.addEventListener("click", () => {
    if (!editorReady || !editor) return;

    const language = languageSelect.value;
    const code = editor.getValue();

    const blob = new Blob(
        [code],
        { type: "text/plain;charset=utf-8" }
    );

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = fileNames[language];

    document.body.appendChild(link);
    link.click();
    link.remove();

    URL.revokeObjectURL(url);
});

// ==========================================
// COPY PROGRAM OUTPUT
// ==========================================

copyBtn.addEventListener("click", async () => {
    const text = output.innerText || output.textContent || "";

    try {
        await navigator.clipboard.writeText(text);
        copyBtn.querySelector("span").textContent = "Copied!";

        setTimeout(() => {
            copyBtn.querySelector("span").textContent = "Copy";
        }, 1500);

    } catch (error) {
        const temporary = document.createElement("textarea");

        temporary.value = text;
        temporary.style.position = "fixed";
        temporary.style.opacity = "0";

        document.body.appendChild(temporary);
        temporary.select();

        const copied = document.execCommand("copy");
        temporary.remove();

        copyBtn.querySelector("span").textContent =
            copied ? "Copied!" : "Failed";

        setTimeout(() => {
            copyBtn.querySelector("span").textContent = "Copy";
        }, 1500);
    }
});

// ==========================================
// RUN AND ANALYZE CODE
// ==========================================

let activeSessionId = null;

function createInteractiveTerminal() {
    output.textContent = "";

    const terminalText = document.createElement("pre");
    terminalText.className = "output-program";
    terminalText.textContent = "Starting program...\n";

    const inputRow = document.createElement("div");
    inputRow.className = "terminal-input-row";

    const prompt = document.createElement("span");
    prompt.className = "terminal-prompt";
    prompt.textContent = ">";

    const inputField = document.createElement("input");
    inputField.type = "text";
    inputField.className = "terminal-input";
    inputField.placeholder = "Type input and press Enter...";
    inputField.autocomplete = "off";
    inputField.spellcheck = false;

    const sendButton = document.createElement("button");
    sendButton.type = "button";
    sendButton.className = "terminal-send-btn";
    sendButton.textContent = "Send";

    inputRow.append(prompt, inputField, sendButton);
    output.append(terminalText, inputRow);

    async function sendInput() {
        const value = inputField.value;

        if (!value.trim() || !activeSessionId) return;

        sendButton.disabled = true;
        inputField.disabled = true;

        try {
            const response = await fetch(
                `/api/run/${activeSessionId}/input`,
                {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify({
                        input: value + "\n"
                    })
                }
            );

            const result = await response.json();

            if (!response.ok || !result.success) {
                terminalText.textContent +=
                    "\n[Input could not be sent: " +
                    (result.message || "Program is not running.") +
                    "]\n";
            } else {
                terminalText.textContent += "> " + value + "\n";
            }

        } catch (error) {
            terminalText.textContent += "\n[Could not send input.]\n";
        }

        inputField.value = "";
        inputField.disabled = false;
        sendButton.disabled = false;
        inputField.focus();
    }
    sendButton.addEventListener("click", sendInput);

    inputField.addEventListener("keydown", event => {
        if (event.key === "Enter") {
            event.preventDefault();
            sendInput();
        }
    });

    return {
        terminalText,
        inputField
    };
}

runBtn.addEventListener("click", async () => {
    if (!editorReady || !editor) {
        showOutput("The code editor is still loading. Please wait.");
        return;
    }

    const language = languageSelect.value;
    const code = editor.getValue();

    if (!code.trim()) {
        showOutput("Please write some code before running.", "error");
        return;
    }

    runBtn.disabled = true;
    runBtn.querySelector("span").textContent = "Running...";

    resetPhases();

    [
        ["lexicalStatus", "Analyzing..."],
        ["syntaxStatus", "Waiting..."],
        ["astStatus", "Waiting..."],
        ["symbolStatus", "Waiting..."],
        ["semanticStatus", "Waiting..."]
    ].forEach(([id, status]) => {
        setStatus(id, status);
    });

    setIntermediateStatus("Waiting...");

    activeSessionId = null;

    const terminal = createInteractiveTerminal();

    try {
        const [runResponse, analysisResponse] = await Promise.all([
            fetch("/api/run/start", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    language,
                    code
                })
            }),

            fetch("/api/analyze", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    language,
                    code
                })
            })
        ]);

        const runResult = await runResponse.json();
        const analysisResult = await analysisResponse.json();

        if (analysisResponse.ok) {
            renderAllPhases(analysisResult, language);
        } else {
            setPhase(
                "lexicalResult",
                analysisResult.message || "Analysis request failed."
            );
            setStatus("lexicalStatus", "Request failed", false);
        }

        if (!runResponse.ok || !runResult.success) {
            terminal.terminalText.textContent =
                runResult.output || "Program could not start.";

            terminal.inputField.disabled = true;
            return;
        }

        activeSessionId = runResult.sessionId;

        terminal.terminalText.textContent =
            "Program started. Enter input below if required.\n";

        terminal.inputField.focus();

        // Poll only newly generated program output.
        let outputOffset = 0;

        while (activeSessionId) {
            await new Promise(resolve => setTimeout(resolve, 200));

            const response = await fetch(
                `/api/run/${activeSessionId}/output?offset=${outputOffset}`
            );

            if (!response.ok) {
                terminal.terminalText.textContent +=
                    "\nCould not retrieve program output.\n";
                break;
            }

            const result = await response.json();

            if (result.output) {
                terminal.terminalText.textContent += result.output;
            }

            outputOffset = result.nextOffset ?? outputOffset;

            output.scrollTop = output.scrollHeight;

            if (!result.running) {
                break;
            }
        }

        terminal.inputField.disabled = true;

        if (activeSessionId) {
            activeSessionId = null;
        }

    } catch (error) {
        console.error("CompileX error:", error);

        terminal.terminalText.textContent =
            "Could not connect to the CompileX backend.\n\n" +
            "Please check that the backend server is running.";

        terminal.inputField.disabled = true;

        const resultIds = [
            "lexicalResult",
            "syntaxResult",
            "astResult",
            "symbolResult",
            "semanticResult",
            "intermediateResult"
        ];

        resultIds.forEach(id => {
            setPhase(
                id,
                "Analysis could not be completed. Check the backend server."
            );
        });

        [
            "lexicalStatus",
            "syntaxStatus",
            "astStatus",
            "symbolStatus",
            "semanticStatus"
        ].forEach(id => {
            setStatus(id, "Backend connection failed", false);
        });

        setIntermediateStatus("Backend connection failed", false);

    } finally {
        activeSessionId = null;
        runBtn.disabled = false;
        runBtn.querySelector("span").textContent = "Run Code";
    }
});
// INITIAL STATE
// ==========================================

resetPhases();
