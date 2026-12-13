"use strict";

// ==========================================
// COMPILEX - FRONTEND APPLICATION
// ==========================================

const languageSelect = document.getElementById("language");
const fileName = document.getElementById("fileName");
const output = document.getElementById("output");
const runBtn = document.getElementById("runBtn");
const analyzeBtn = document.getElementById("analyzeBtn");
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

  monaco.editor.defineTheme("compilex-dark", {
    base: "vs-dark",
    inherit: true,

    rules: [
        { token: "", foreground: "FFFFFF" },
        { token: "keyword", foreground: "569CD6" },
        { token: "string", foreground: "CE9178" },
        { token: "number", foreground: "B5CEA8" },
        { token: "comment", foreground: "7F9F8F", fontStyle: "italic" },
        { token: "type", foreground: "4EC9B0" },
        { token: "identifier", foreground: "FFFFFF" }
    ],

    colors: {
        "editor.background": "#101D35",
        "editor.foreground": "#FFFFFF",
        "editorLineNumber.foreground": "#7890AD",
        "editorLineNumber.activeForeground": "#FFFFFF",
        "editorGutter.background": "#101D35",
        "editor.lineHighlightBackground": "#1B2E49",
        "editor.selectionBackground": "#365C85",
        "editorCursor.foreground": "#69C5F5"
    }
});

monaco.editor.setTheme("compilex-dark");
    editor = monaco.editor.create(
        document.getElementById("editor"),
        {
            value: starterCode.c,
            language: "c",
            theme: "compilex-dark",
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
                top: 8,
                bottom: 8
            }
        }
    );

    editorReady = true;

    editor.onDidChangeModelContent(() => {
        invalidateResults("Source code changed. Previous results are outdated.");
    });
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

    const icon = success === true
        ? '<span class="phase-status-icon" aria-hidden="true">&#10003;</span>'
        : success === false
            ? '<span class="phase-status-icon" aria-hidden="true">&#10005;</span>'
            : '';
    element.innerHTML =
        icon + '<span class="phase-status-text">' +
        escapeCompileXHTML(status) + '</span>';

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
    setStatus("intermediateStatus", status, success);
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
        ["semanticResult", "semanticStatus"],
        ["optimizationResult", "optimizationStatus"],
        ["codeGenerationResult", "codeGenerationStatus"]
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

function escapeLexicalHTML(value) {
    return String(value ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

function renderLexical(lexical, language) {
    if (!lexical) {
        setPhase("lexicalResult", "Lexical analysis was not completed.");
        setStatus("lexicalStatus", "Not completed", false);
        return;
    }

    const tokens = lexical.tokens || [];
    const errors = lexical.errors || [];

    const countType = (types) =>
        tokens.filter(token => types.includes(token.type)).length;

    const statistics = [
        { label: "Keywords", count: countType(["KEYWORD"]), color: "keyword" },
        { label: "Identifiers", count: countType(["IDENTIFIER"]), color: "identifier" },
        { label: "Operators", count: countType(["OPERATOR"]), color: "operator" },
        {
            label: "Literals",
            count: tokens.filter(token => String(token.type || "").endsWith("_LITERAL")).length,
            color: "literal"
        },
        { label: "Punctuators", count: countType(["PUNCTUATION", "PUNCTUATOR"]), color: "punctuation" },
        { label: "Comments", count: countType(["COMMENT"]), color: "identifier" },
        { label: "Preprocessor Directives", count: countType(["PREPROCESSOR_DIRECTIVE"]), color: "keyword" }
    ];

    setStatus(
        "lexicalStatus",
        lexical.success ? "Analysis Successful" : "Errors Found",
        lexical.success
    );

    const phase = document.getElementById("lexicalResult");
    if (!phase) return;

    const description = phase.closest(".phase-content")?.querySelector("p");

    if (description) {
        description.textContent = lexical.success
            ? "Tokenization of source code completed successfully."
            : "Tokenization completed with lexical errors.";
    }

    const rows = tokens.map((token, index) => `
        <tr>
            <td>${index + 1}</td>
            <td class="lexical-token-value">${escapeLexicalHTML(token.value)}</td>
            <td class="lexical-token-type">${escapeLexicalHTML(token.type === "PUNCTUATION" ? "PUNCTUATOR" : token.type)}</td>
            <td>${escapeLexicalHTML(token.line ?? "-")}</td>
            <td>${escapeLexicalHTML(token.column ?? "-")}</td>
        </tr>
    `).join("");

    const statisticItems = statistics.map(item => `
        <div class="lexical-stat-item">
            <span class="lexical-stat-dot lexical-dot-${item.color}"></span>
            <span>${item.label}: <strong>${item.count}</strong></span>
        </div>
    `).join("");

    const errorContent = errors.length
        ? `<div class="lexical-error-list">
            ${errors.map(error => {
                if (typeof error === "string") {
                    return `<div>${escapeLexicalHTML(error)}</div>`;
                }

                const message = error.message || error.description || "Unknown lexical error";
                const location = error.line != null
                    ? ` (Line ${error.line}${error.column != null ? `, Column ${error.column}` : ""})`
                    : "";

                return `<div>${escapeLexicalHTML(message + location)}</div>`;
            }).join("")}
           </div>`
        : `<div class="lexical-success-message">
                <span class="lexical-success-icon">&#10003;</span>
                No lexical errors found.
           </div>`;

    phase.innerHTML = `
        <div class="lexical-report">

            <section class="lexical-reference-section">
                <div class="lexical-reference-heading">
                    <span class="lexical-section-icon">&#9776;</span>
                    <span>Token Analysis Report</span>
                </div>

                <div class="lexical-summary">
                    <div><span>Status</span><b class="${lexical.success ? "lexical-good" : "lexical-bad"}">${lexical.success ? "SUCCESS" : "FAILED"}</b></div>
                    <div><span>Total Tokens</span><b>${Number(lexical.totalTokens ?? tokens.length)}</b></div>
                    <div><span>Total Errors</span><b>${Number(lexical.totalErrors ?? errors.length)}</b></div>
                </div>
            </section>

            <section class="lexical-reference-section lexical-token-section">
                <div class="lexical-reference-heading">
                    <span class="lexical-section-icon">&#9638;</span>
                    <span>Token Table</span>
                </div>

                <div class="lexical-table-wrap">
                    <table class="lexical-token-table">
                        <thead>
                            <tr>
                                <th>No.</th>
                                <th>Token</th>
                                <th>Token Type</th>
                                <th>Line</th>
                                <th>Column</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${rows || `<tr><td colspan="5">No tokens found.</td></tr>`}
                        </tbody>
                    </table>
                </div>
                <div class="lexical-table-footer">Showing all ${tokens.length} tokens.</div>
            </section>

            <section class="lexical-reference-section">
                <div class="lexical-reference-heading">
                    <span class="lexical-section-icon">&#9679;</span>
                    <span>Token Statistics</span>
                </div>
                <div class="lexical-stat-list">
                    ${statisticItems}
                </div>
            </section>

            <section class="lexical-reference-section lexical-errors-section">
                <div class="lexical-reference-heading">
                    <span class="lexical-section-icon">&#9823;</span>
                    <span>Lexical Errors</span>
                </div>
                ${errorContent}
            </section>

        </div>
    `;
}

// ==========================================

// ==========================================
// PHASE 02 + PHASE 03 FULL-SCREEN WORKSPACE
// ==========================================

let analysisWorkspaceState = null;

function ensureAnalysisWorkspace() {
    if (analysisWorkspaceState) {
        return analysisWorkspaceState;
    }

    const workspace = document.querySelector(".workspace");
    const phaseList = document.querySelector(".phase-list");
    const syntaxResult = document.getElementById("syntaxResult");
    const astResult = document.getElementById("astResult");

    if (!workspace || !phaseList || !syntaxResult || !astResult) {
        console.error("Could not initialize the analysis workspace.");
        return null;
    }

    const syntaxPhase = syntaxResult.closest("details.phase");
    const astPhase = astResult.closest("details.phase");

    if (!syntaxPhase || !astPhase) {
        console.error("Phase 02 or Phase 03 element was not found.");
        return null;
    }

    const view = document.createElement("section");
    view.id = "analysisWorkspace";
    view.innerHTML = `
        <div class="analysis-toolbar">
            <div class="analysis-toolbar-heading">
                <span class="analysis-toolbar-icon">&#9670;</span>
                <div>
                    <strong>Compilation Analysis</strong>
                    <small>Syntax Analyzer and Abstract Syntax Tree</small>
                </div>
            </div>


        </div>

        <div class="analysis-panels">
            <div class="analysis-panel-slot" id="syntaxPanelSlot"></div>
            <div class="analysis-panel-slot" id="astPanelSlot"></div>
        </div>
    `;

    workspace.appendChild(view);

    const phases = [
        {
            element: syntaxPhase,
            slot: view.querySelector("#syntaxPanelSlot")
        },
        {
            element: astPhase,
            slot: view.querySelector("#astPanelSlot")
        }
    ];

    const savedPhases = phases.map(item => {
        const placeholder = document.createComment("CompileX phase position");
        const parent = item.element.parentNode;
        const wasOpen = item.element.open;

        parent.insertBefore(placeholder, item.element);
        item.slot.appendChild(item.element);
        item.element.open = true;

        return {
            element: item.element,
            placeholder,
            wasOpen
        };
    });

    const state = {
        workspace,
        view,
        savedPhases
    };

    analysisWorkspaceState = state;


    return state;
}

function showAnalysisWorkspace() {
    const state = ensureAnalysisWorkspace();

    if (!state) return;

    state.workspace.classList.add("analysis-mode");

    state.savedPhases.forEach(item => {
        item.element.open = true;
    });

    window.dispatchEvent(new Event("resize"));
}

function restoreEditorWorkspace() {
    const state = analysisWorkspaceState;

    if (!state) return;

    state.savedPhases.forEach(item => {
        if (item.placeholder.parentNode) {
            item.placeholder.parentNode.insertBefore(
                item.element,
                item.placeholder
            );

            item.placeholder.remove();
        }

        item.element.open = item.wasOpen;
    });

    state.workspace.classList.remove("analysis-mode");

    window.dispatchEvent(new Event("resize"));
}

// ==========================================
// SAFE HTML TEXT HELPER
// ==========================================

function escapeCompileXHTML(value) {
    return String(value ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

// PHASE 2 - SYNTAX ANALYSIS
// ==========================================
function renderSyntax(syntax) {
    const result = document.getElementById("syntaxResult");
    if (!result) return;

    const escapeHTML = escapeCompileXHTML;

    if (!syntax) {
        setStatus("syntaxStatus", "Not completed", false);

        result.innerHTML = `
            <div class="syntax-report">
                <div class="syntax-message syntax-message-error">
                    <span class="syntax-message-icon">!</span>
                    <div>
                        <strong>Syntax Analysis Not Completed</strong>
                        <p>The parser did not return a syntax analysis result.</p>
                    </div>
                </div>
            </div>`;

        return;
    }

    const errors = Array.isArray(syntax.errors) ? syntax.errors : [];
    const trace = Array.isArray(syntax.trace) ? syntax.trace : [];
    const traceTruncated = syntax.traceTruncated === true;
    const traceLimit = Number(syntax.traceLimit ?? 3000);
    const successful = syntax.success === true;
    const totalErrors = Number(syntax.totalErrors ?? errors.length);

    setStatus(
        "syntaxStatus",
        successful ? "Analysis Successful" : "Errors Found",
        successful
    );

    const description = result.closest(".phase-content")?.querySelector("p");

    if (description) {
        description.textContent = successful
            ? "Grammar validation completed successfully."
            : "The parser found syntax errors while checking the source code.";
    }

    const errorRows = errors.length
        ? errors.map((error, index) => `
            <tr>
                <td>${index + 1}</td>
                <td>${escapeHTML(error.message || "Syntax error")}</td>
                <td>${escapeHTML(error.found ?? "EOF")}</td>
                <td>${escapeHTML(error.line ?? "-")}</td>
                <td>${escapeHTML(error.column ?? "-")}</td>
            </tr>
        `).join("")
        : `
            <tr>
                <td colspan="5" class="syntax-empty-cell">
                    No syntax errors found
                </td>
            </tr>`;

    const parserMessage = syntax.message
        ? escapeHTML(syntax.message)
        : successful
            ? "The source code follows the supported grammar."
            : "The parser found syntax errors in the source code.";

    function readableAction(item) {
        const action = String(item.action || "").toUpperCase();

        const rule = String(item.rule || "")
            .replace(/^parse/, "")
            .replace(/([a-z])([A-Z])/g, "$1 $2")
            .trim();

        const ruleName = rule || "parser rule";

        const actionLabels = {
            "ENTER RULE": `Enter ${ruleName}`,
            "EXIT RULE": `Complete ${ruleName}`,
            "CONSUME TOKEN": "Consume token",
            "MATCH EXPECTED": "Match expected token",
            "EXPECTED TOKEN": "Check expected token",
            "RULE ERROR": "Rule error",
            "SYNTAX ERROR": "Syntax error",
            "ERROR RECOVERY": "Error recovery"
        };

        return actionLabels[action] || item.action || "Parser operation";
    }

    function traceStatus(item) {
        const action = String(item.action || "").toUpperCase();

        if (action.includes("ERROR")) return "ERROR";
        if (action.includes("RECOVERY")) return "RECOVERY";

        return successful ? "OK" : "CHECKED";
    }

    const traceRows = trace.length
        ? trace.map(item => {
            const tooltip = [
                `Rule: ${item.rule ?? "-"}`,
                `Line: ${item.line ?? "-"}`,
                `Column: ${item.column ?? "-"}`,
                `Detail: ${item.detail ?? "-"}`
            ].join(" | ");

            const status = traceStatus(item);

            return `
                <tr title="${escapeHTML(tooltip)}">
                    <td>${escapeHTML(item.step ?? "-")}</td>
                    <td class="syntax-trace-token">
                        ${escapeHTML(item.token ?? "-")}
                    </td>
                    <td>
                        <span class="syntax-trace-action">
                            ${escapeHTML(readableAction(item))}
                        </span>
                    </td>
                    <td>
                        <span class="syntax-trace-status ${status.toLowerCase()}">
                            ${status === "OK" ? "&#10003; " : ""}
                            ${status}
                        </span>
                    </td>
                </tr>
            `;
        }).join("")
        : `
            <tr>
                <td colspan="4" class="syntax-empty-cell">
                    Parser trace is not available.
                </td>
            </tr>`;

    result.innerHTML = `
        <div class="syntax-report">

            <section class="syntax-section">
                <h3 class="syntax-section-title">
                    <span class="syntax-section-icon">&#9776;</span>
                    Syntax Analysis Report
                </h3>

                <div class="syntax-summary-grid">
                    <div class="syntax-summary-card">
                        <span class="syntax-summary-label">Status</span>
                        <strong class="${successful ? "syntax-good-text" : "syntax-bad-text"}">
                            ${successful ? "SUCCESS" : "FAILED"}
                        </strong>
                    </div>

                    <div class="syntax-summary-card">
                        <span class="syntax-summary-label">Total Syntax Errors</span>
                        <strong>${totalErrors}</strong>
                    </div>

                    <div class="syntax-summary-card">
                        <span class="syntax-summary-label">Parser Status</span>
                        <strong class="${successful ? "syntax-good-text" : "syntax-bad-text"}">
                            ${successful ? "PASSED" : "FAILED"}
                        </strong>
                    </div>
                </div>
            </section>

            <section class="syntax-section">
                <h3 class="syntax-section-title">
                    <span class="syntax-section-icon">&#8644;</span>
                    Parsing Trace
                    <span class="syntax-count">${trace.length}</span>
                </h3>

                <p class="syntax-trace-description">
                    Actual parser operations. Hover over a row to inspect its rule,
                    source position, and parser detail.
                </p>

                ${traceTruncated ? `<p class="syntax-trace-description">Trace limited to ${traceLimit} entries. Some parser operations were omitted.</p>` : ""}

                <div class="syntax-trace-table-wrap">
                    <table class="syntax-trace-table syntax-trace-compact">
                        <thead>
                            <tr>
                                <th>Step</th>
                                <th>Token / Element</th>
                                <th>Action</th>
                                <th>Status</th>
                            </tr>
                        </thead>
                        <tbody>${traceRows}</tbody>
                    </table>
                </div>
            </section>

            <section class="syntax-section">
                <h3 class="syntax-section-title">
                    <span class="syntax-section-icon">&#10003;</span>
                    Grammar Validation
                </h3>

                <div class="syntax-validation-panel ${successful ? "" : "is-error"}">
                    <span class="syntax-validation-icon">
                        ${successful ? "&#10003;" : "!"}
                    </span>
                    <div>
                        <strong>
                            ${successful
                                ? "All grammar rules are satisfied."
                                : "Grammar validation failed."}
                        </strong>
                        <p>
                            ${successful
                                ? "The source code passed the supported grammar checks."
                                : "Review the parser errors below."}
                        </p>
                    </div>
                </div>
            </section>

            <section class="syntax-section">
                <h3 class="syntax-section-title">
                    <span class="syntax-section-icon">&#9888;</span>
                    Syntax Errors
                    <span class="syntax-count">${totalErrors}</span>
                </h3>

                ${errors.length ? `
                    <div class="syntax-table-wrap">
                        <table class="syntax-table">
                            <thead>
                                <tr>
                                    <th>No.</th>
                                    <th>Error Message</th>
                                    <th>Found</th>
                                    <th>Line</th>
                                    <th>Column</th>
                                </tr>
                            </thead>
                            <tbody>${errorRows}</tbody>
                        </table>
                    </div>
                ` : `
                    <div class="syntax-no-errors">
                        <span>&#10003;</span>
                        <strong>No syntax errors found</strong>
                        <p>All checked syntax passed successfully.</p>
                    </div>
                `}
            </section>

        </div>
    `;
}

// PHASE 3 - ABSTRACT SYNTAX TREE
// ==========================================

function renderAST(ast) {
    const result = document.getElementById("astResult");
    if (!result) return;

    if (!ast || typeof ast !== "object" || typeof ast.type !== "string") {
        setPhase(
            "astResult",
            "AST generation was not completed because lexical or syntax analysis failed."
        );
        setStatus("astStatus", "AST Not Generated", false);
        return;
    }

    const escapeHTML = escapeCompileXHTML;
    const nodeMap = new Map();
    const parentMap = new Map();
    const rows = [];

    const statistics = {
        total: 0,
        declarations: 0,
        expressions: 0,
        calls: 0,
        returns: 0
    };

    let truncated = false;

    function isASTNode(value) {
        return value &&
            typeof value === "object" &&
            !Array.isArray(value) &&
            typeof value.type === "string";
    }

    function getChildren(node) {
        const children = [];

        function inspect(value) {
            if (!value || typeof value !== "object") return;

            if (Array.isArray(value)) {
                value.forEach(inspect);
                return;
            }

            if (isASTNode(value)) {
                children.push(value);
                return;
            }

            Object.values(value).forEach(inspect);
        }

        Object.values(node).forEach(inspect);
        return children;
    }

    function friendlyType(node) {
        switch (node.type) {
            case "Program":
                return "Program";
            case "FunctionDeclaration":
                return "Function";
            case "VariableDeclaration":
                return "Variable Declaration";
            case "VariableDeclarator":
                return "Declaration";
            case "BinaryExpression":
                return "Binary Expression";
            case "CallExpression":
                return "Function Call";
            case "ReturnStatement":
                return "Return";
            case "Identifier":
                return "Identifier";
            case "Literal": {
                const literalType = String(node.literalType || "").toUpperCase();

                if (literalType.includes("INTEGER")) return "Integer Literal";
                if (literalType.includes("FLOAT")) return "Float Literal";
                if (literalType.includes("STRING")) return "String Literal";
                if (literalType.includes("CHAR")) return "Character Literal";
                if (literalType.includes("BOOLEAN")) return "Boolean Literal";

                return "Literal";
            }
            case "BlockStatement":
                return "Block";
            case "ExpressionStatement":
                return "Expression Statement";
            default:
                return node.type || "Unknown";
        }
    }

    function displayValue(node) {
        if (node.type === "Program") return "-";

        if (node.type === "FunctionDeclaration") {
            return node.name || "unnamed";
        }

        if (node.type === "VariableDeclaration") {
            return node.dataType || "-";
        }

        if (node.type === "VariableDeclarator") {
            return node.name || "unnamed";
        }

        if (node.type === "BinaryExpression") {
            return node.operator || "-";
        }

        if (node.type === "CallExpression") {
            const callee = node.callee;
            return isASTNode(callee)
                ? `${callee.name || friendlyType(callee)}()`
                : "Function Call";
        }

        if (node.type === "Identifier") {
            return node.name || "-";
        }

        if (node.type === "Literal") {
            return node.value ?? "-”";
        }

        if (node.type === "ReturnStatement") {
            const argument = node.argument;

            if (isASTNode(argument)) {
                return argument.value ?? argument.name ?? friendlyType(argument);
            }

            return argument ?? "-";
        }

        return node.name ?? node.value ?? node.operator ?? "-";
    }

    function describeNode(node) {
        if (!node) return "None";

        const type = friendlyType(node);
        const value = displayValue(node);

        if (value === "-" || value === "" || value === null) {
            return type;
        }

        return `${type} (${value})`;
    }

    function visit(node, parent = null, depth = 0) {
        if (!isASTNode(node)) return;

        if (depth > 100 || rows.length >= 500) {
            truncated = true;
            return;
        }

        const id = String(rows.length + 1);
        const children = getChildren(node);

        const row = {
            id,
            node,
            parent,
            children
        };

        rows.push(row);
        nodeMap.set(id, node);

        if (parent) {
            parentMap.set(id, parent);
        }

        const type = node.type || "";

        if (type.includes("Declaration") || type.includes("Declarator")) {
            statistics.declarations++;
        }

        if (type.endsWith("Expression")) {
            statistics.expressions++;
        }

        if (type === "CallExpression") {
            statistics.calls++;
        }

        if (type === "ReturnStatement") {
            statistics.returns++;
        }

        children.forEach(child => visit(child, node, depth + 1));
    }

    function renderSelectedDetails(node, id) {
        const details = result.querySelector("#astSelectedNodeDetails");
        if (!details) return;

        const parent = parentMap.get(id);
        const children = getChildren(node);

        const properties = [
            ["Node Type", friendlyType(node)],
            ["Value", String(displayValue(node))]
        ];

        if (node.operator !== undefined) {
            properties.push(["Operator", String(node.operator)]);
        }

        if (node.left !== undefined) {
            properties.push([
                "Left Child",
                isASTNode(node.left) ? describeNode(node.left) : String(node.left)
            ]);
        }

        if (node.right !== undefined) {
            properties.push([
                "Right Child",
                isASTNode(node.right) ? describeNode(node.right) : String(node.right)
            ]);
        }

        if (node.callee !== undefined) {
            properties.push([
                "Function",
                isASTNode(node.callee) ? describeNode(node.callee) : String(node.callee)
            ]);
        }

        if (node.argument !== undefined) {
            properties.push([
                "Return Argument",
                isASTNode(node.argument) ? describeNode(node.argument) : String(node.argument)
            ]);
        }

        properties.push(["Parent", parent ? describeNode(parent) : "None (Root)"]);

        properties.push([
            "Children",
            children.length
                ? children.map(child => describeNode(child)).join(", ")
                : "None"
        ]);

        properties.push(["Source Line", node.line ?? "-"]);
        properties.push(["Source Column", node.column ?? "-"]);

        details.innerHTML = properties.map(([label, value]) => `
            <div class="ast-property">
                <span>${escapeHTML(label)}</span>
                <strong>${escapeHTML(String(value))}</strong>
            </div>
        `).join("");
    }

    try {
        visit(ast);

        if (rows.length === 0) {
            throw new Error("The AST contains no readable nodes.");
        }

        statistics.total = rows.length;

        const tableRows = rows.map(row => `
            <tr
                class="ast-data-row"
                data-ast-node-id="${row.id}"
                tabindex="0"
                role="button"
                aria-label="Select ${escapeHTML(describeNode(row.node))}"
            >
                <td>${row.id}</td>
                <td>${escapeHTML(friendlyType(row.node))}</td>
                <td>${escapeHTML(String(displayValue(row.node)))}</td>
            </tr>
        `).join("");

        result.innerHTML = `
            <div class="ast-report">

                <div class="ast-table-header">
                    <span class="ast-table-heading">
                        <span class="ast-section-icon">&#9670;</span>
                        AST Node Table
                    </span>

                    <span class="ast-total-count">
                        Total Nodes: <strong>${statistics.total}</strong>
                    </span>
                </div>

                ${truncated ? `
                    <p class="ast-description">
                        Notice: Display limited to 500 nodes or 100 levels.
                    </p>
                ` : ""}

                <div class="ast-node-table-wrap">
                    <table class="ast-node-table">
                        <thead>
                            <tr>
                                <th>ID</th>
                                <th>Node Type</th>
                                <th>Value</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${tableRows}
                        </tbody>
                    </table>
                </div>

                <section class="ast-selected-section">
                    <h3 class="ast-section-title">
                        <span class="ast-section-icon">&#9673;</span>
                        Selected Node Details
                    </h3>

                    <div id="astSelectedNodeDetails" class="ast-properties-grid">
                        <p class="ast-description">Select a node to view its properties.</p>
                    </div>
                </section>

                <details class="ast-statistics-disclosure">
                    <summary>
                        <span class="ast-section-icon">&#9638;</span>
                        AST Statistics
                    </summary>

                    <div class="ast-statistics-grid">
                        <div class="ast-stat-card">
                            <span>Total Nodes</span>
                            <strong>${statistics.total}</strong>
                        </div>

                        <div class="ast-stat-card">
                            <span>Declaration Nodes</span>
                            <strong>${statistics.declarations}</strong>
                        </div>

                        <div class="ast-stat-card">
                            <span>Expression Nodes</span>
                            <strong>${statistics.expressions}</strong>
                        </div>

                        <div class="ast-stat-card">
                            <span>Function Call Nodes</span>
                            <strong>${statistics.calls}</strong>
                        </div>

                        <div class="ast-stat-card">
                            <span>Return Nodes</span>
                            <strong>${statistics.returns}</strong>
                        </div>
                    </div>
                </details>

            </div>
        `;

        result.__astNodeMap = nodeMap;
        result.__astStatistics = statistics;

        result.onclick = event => {
            const row = event.target.closest("tr[data-ast-node-id]");
            if (!row || !result.contains(row)) return;

            const id = row.dataset.astNodeId;
            const selectedNode = nodeMap.get(id);

            if (!selectedNode) return;

            result.querySelectorAll(".ast-data-row.selected")
                .forEach(item => item.classList.remove("selected"));

            row.classList.add("selected");
            renderSelectedDetails(selectedNode, id);
        };

        result.onkeydown = event => {
            if (event.key !== "Enter" && event.key !== " ") return;

            const row = event.target.closest("tr[data-ast-node-id]");
            if (!row || !result.contains(row)) return;

            event.preventDefault();
            row.click();
        };

        const firstRow = result.querySelector(".ast-data-row");

        if (firstRow) {
            firstRow.classList.add("selected");
            renderSelectedDetails(nodeMap.get(firstRow.dataset.astNodeId), firstRow.dataset.astNodeId);
        }

        setStatus("astStatus", "AST Generated", true);

    } catch (error) {
        console.error("AST rendering failed:", error);

        result.innerHTML = `
            <div class="ast-empty">
                AST generation failed: ${escapeHTML(error.message || "Unable to display AST.")}
            </div>
        `;

        setStatus("astStatus", "AST Generation Failed", false);
    }
}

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
    const phases = { ...result };
    const skipped = message => ({
        success: false,
        skipped: true,
        message: "Skipped: " + message
    });

    // A later phase is never shown as successful when its prerequisite failed.
    if (!phases.lexical || phases.lexical.success !== true) {
        phases.syntax = skipped("lexical analysis did not succeed.");
        phases.ast = null;
        phases.symbolTable = skipped("lexical analysis did not succeed.");
        phases.semantic = skipped("lexical analysis did not succeed.");
        phases.intermediateCode = skipped("lexical analysis did not succeed.");
        phases.optimization = skipped("lexical analysis did not succeed.");
        phases.codeGeneration = skipped("lexical analysis did not succeed.");
    } else if (!phases.syntax || phases.syntax.success !== true) {
        phases.ast = null;
        phases.symbolTable = skipped("syntax analysis did not succeed.");
        phases.semantic = skipped("syntax analysis did not succeed.");
        phases.intermediateCode = skipped("syntax analysis did not succeed.");
        phases.optimization = skipped("syntax analysis did not succeed.");
        phases.codeGeneration = skipped("syntax analysis did not succeed.");
    } else if (!phases.ast) {
        phases.symbolTable = skipped("the Abstract Syntax Tree was not generated.");
        phases.semantic = skipped("the Abstract Syntax Tree was not generated.");
        phases.intermediateCode = skipped("the Abstract Syntax Tree was not generated.");
        phases.optimization = skipped("the Abstract Syntax Tree was not generated.");
        phases.codeGeneration = skipped("the Abstract Syntax Tree was not generated.");
    } else if (!phases.symbolTable || phases.symbolTable.success !== true) {
        phases.semantic = skipped("symbol table generation did not succeed.");
        phases.intermediateCode = skipped("symbol table generation did not succeed.");
        phases.optimization = skipped("symbol table generation did not succeed.");
        phases.codeGeneration = skipped("symbol table generation did not succeed.");
    } else if (!phases.semantic || phases.semantic.success !== true) {
        phases.intermediateCode = skipped("semantic analysis did not succeed.");
        phases.optimization = skipped("semantic analysis did not succeed.");
        phases.codeGeneration = skipped("semantic analysis did not succeed.");
    } else if (!phases.intermediateCode || phases.intermediateCode.success !== true) {
        phases.optimization = skipped("intermediate code generation did not succeed.");
        phases.codeGeneration = skipped("intermediate code generation did not succeed.");
    } else if (!phases.optimization || phases.optimization.success !== true) {
        phases.codeGeneration = skipped("code optimization did not succeed.");
    }

    renderLexical(phases.lexical, language);
    renderSyntax(phases.syntax);
    renderAST(phases.ast);
    window.renderSymbolTable ? window.renderSymbolTable(phases.symbolTable) : renderSymbolTable(phases.symbolTable);
    window.renderSemantic ? window.renderSemantic(phases.semantic) : renderSemantic(phases.semantic);
    window.renderIntermediate ? window.renderIntermediate(phases.intermediateCode) : renderIntermediate(phases.intermediateCode);

    if (window.renderOptimization) window.renderOptimization(phases.optimization);
    if (window.renderCodeGeneration) window.renderCodeGeneration(phases.codeGeneration);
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
        "Language changed. Click Compile to compile and run the program."
    );
});

// ==========================================
// CLEAR EDITOR
// ==========================================

clearBtn.addEventListener("click", () => {
    if (!editorReady || !editor) return;

    editor.setValue("");

    resetPhases();

    showOutput("Editor cleared. Write your code and click Compile.");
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

function programMayReadInput(language, sourceCode) {
    // Ignore strings and comments to reduce false detections.
    const code = sourceCode
        .replace(/"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`/gs, " ")
        .replace(/\/\*[\s\S]*?\*\//g, " ")
        .replace(/\/\/.*$/gm, " ");

    if (language === "c") {
        return /\b(?:scanf|getchar)\s*\(/.test(code) ||
            /\b(?:fscanf|getc)\s*\(\s*stdin\s*,?/.test(code) ||
            /\bfgets\s*\([^;]*,\s*stdin\s*\)/s.test(code);
    }

    if (language === "cpp") {
        return /\b(?:std\s*::\s*)?cin\s*(?:>>|\.\s*(?:get|getline|ignore|read)\s*\()/.test(code) ||
            /\b(?:std\s*::\s*)?getline\s*\(\s*(?:std\s*::\s*)?cin\s*,/.test(code) ||
            /\bgetchar\s*\(/.test(code);
    }

    if (language === "java") {
        const scannerCreated = /\bnew\s+(?:[\w$]+\s*\.\s*)*Scanner\s*\(\s*System\s*\.\s*in\s*\)/.test(code);
        const scannerRead = /\.\s*(?:next(?:Int|Line|Double|Float|Long|Boolean|Byte|Short)?|hasNext(?:Int|Line|Double|Float|Long|Boolean|Byte|Short)?)\s*\(/.test(code);
        const bufferedInput = /new\s+InputStreamReader\s*\(\s*System\s*\.\s*in\s*\)/.test(code) &&
            /\.\s*readLine\s*\(/.test(code);
        const directInput = /System\s*\.\s*in\s*\.\s*read\s*\(/.test(code);
        const consoleInput = /System\s*\.\s*console\s*\(\s*\)/.test(code) &&
            /\.\s*readLine\s*\(/.test(code);

        return (scannerCreated && scannerRead) || bufferedInput || directInput || consoleInput;
    }

    return false;
}

function createInteractiveTerminal(showInput) {
    output.textContent = "";

    const terminalText = document.createElement("pre");
    terminalText.className = "output-program";
    terminalText.textContent = "Starting program...\n";

    let inputField = null;

    if (showInput) {
        const inputRow = document.createElement("div");
        inputRow.className = "terminal-input-row";

        const prompt = document.createElement("span");
        prompt.className = "terminal-prompt";
        prompt.textContent = ">";

        inputField = document.createElement("input");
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
            output.scrollTop = output.scrollHeight;
        }

        sendButton.addEventListener("click", sendInput);

        inputField.addEventListener("keydown", event => {
            if (event.key === "Enter") {
                event.preventDefault();
                sendInput();
            }
        });

        output.append(terminalText, inputRow);
    } else {
        output.append(terminalText);
    }

    return {
        terminalText,
        inputField
    };
}
function setActionBusy(action, busy) {
    const button = action === "compile" ? runBtn : analyzeBtn;
    const other = action === "compile" ? analyzeBtn : runBtn;
    if (!button || !other) return;

    button.disabled = busy;
    other.disabled = busy;
    button.querySelector("span").textContent = busy
        ? (action === "compile" ? "Compiling..." : "Analyzing...")
        : (action === "compile" ? "Compile" : "Analyze");
    other.querySelector("span").textContent =
        action === "compile" ? "Analyze" : "Compile";
}

let currentActionId = 0;

function invalidateResults(message = "Source code changed. Previous results are outdated.") {
    currentActionId += 1;

    if (activeSessionId) {
        const sessionToStop = activeSessionId;
        activeSessionId = null;
        fetch(`/api/run/${sessionToStop}`, { method: "DELETE" }).catch(() => {});
    }

    if (runBtn && analyzeBtn) {
        runBtn.disabled = false;
        analyzeBtn.disabled = false;
        runBtn.querySelector("span").textContent = "Compile";
        analyzeBtn.querySelector("span").textContent = "Analyze";
    }

    window.__compilexLast = null;
    resetPhases();
    showOutput(message);
}

function getCurrentSource() {
    return {
        language: languageSelect.value,
        code: editor.getValue()
    };
}

function sourceIsUnchanged(source) {
    return editorReady && editor &&
        languageSelect.value === source.language &&
        editor.getValue() === source.code;
}

function appendOutputLine(element, value) {
    if (value === undefined || value === null || value === "") return;
    element.textContent += String(value);
    if (!String(value).endsWith("\n")) element.textContent += "\n";
}

// COMPILE: compile the current source and execute it. No analysis request is made here.
runBtn.addEventListener("click", async () => {
    if (!editorReady || !editor) {
        showOutput("The code editor is still loading. Please wait.", "error");
        return;
    }

    const source = getCurrentSource();
    if (!["c", "cpp", "java"].includes(source.language)) {
        showOutput("Invalid programming language selected.", "error");
        return;
    }
    if (!source.code.trim()) {
        showOutput("Please write some code before compiling.", "error");
        return;
    }

    const actionId = ++currentActionId;
    setActionBusy("compile", true);
    activeSessionId = null;

    const terminal = createInteractiveTerminal(programMayReadInput(source.language, source.code));
    terminal.terminalText.textContent = "Compilation: IN PROGRESS\nExecution: NOT STARTED\n";

    try {
        const response = await fetch("/api/run/start", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(source)
        });
        const runResult = await response.json();

        if (actionId !== currentActionId || !sourceIsUnchanged(source)) {
            if (runResult.sessionId) {
                fetch(`/api/run/${runResult.sessionId}`, { method: "DELETE" }).catch(() => {});
            }
            return;
        }

        if (!response.ok || runResult.success !== true) {
            terminal.terminalText.textContent =
                "Compilation: FAILED\nExecution: NOT STARTED\n\n" +
                String(runResult.output || runResult.message || "The compiler did not return a successful result.");

            if (Array.isArray(runResult.warnings) && runResult.warnings.length) {
                appendOutputLine(terminal.terminalText, "\nCompiler warnings:");
                runResult.warnings.forEach(warning => appendOutputLine(terminal.terminalText, warning));
            }
            if (terminal.inputField) terminal.inputField.disabled = true;
            return;
        }

        if (!runResult.sessionId) {
            terminal.terminalText.textContent =
                "Compilation: SUCCESS\nExecution: COULD NOT START\n\n" +
                String(runResult.output || runResult.message || "The backend did not return an execution session.");
            if (terminal.inputField) terminal.inputField.disabled = true;
            return;
        }

        const sessionId = runResult.sessionId;
        activeSessionId = sessionId;
        terminal.terminalText.textContent =
            "Compilation: SUCCESS\nExecution: RUNNING\n\nProgram output:\n";

        if (Array.isArray(runResult.warnings) && runResult.warnings.length) {
            appendOutputLine(terminal.terminalText, "Compiler warnings:");
            runResult.warnings.forEach(warning => appendOutputLine(terminal.terminalText, warning));
            appendOutputLine(terminal.terminalText, "");
        }

        if (terminal.inputField) terminal.inputField.focus();

        let outputOffset = 0;
        let finalExecutionResult = null;
        let pollingFailed = false;

        while (activeSessionId === sessionId && actionId === currentActionId) {
            await new Promise(resolve => setTimeout(resolve, 200));

            if (!sourceIsUnchanged(source)) break;

            const outputResponse = await fetch(
                `/api/run/${sessionId}/output?offset=${outputOffset}`
            );

            if (!outputResponse.ok) {
                pollingFailed = true;
                appendOutputLine(terminal.terminalText, "\n[Could not retrieve execution output from the backend.]");
                break;
            }

            const result = await outputResponse.json();
            if (result.output) {
                const cleanOutput = String(result.output).trim();
                if (cleanOutput === "Program executed successfully (no output).") {
                    appendOutputLine(terminal.terminalText, "[Program produced no output.]");
                } else if (!/^Program exited with code -?\d+\.$/.test(cleanOutput)) {
                    terminal.terminalText.textContent += result.output;
                }
            }
            if (result.stderr) appendOutputLine(terminal.terminalText, result.stderr);
            if (result.error) appendOutputLine(terminal.terminalText, result.error);

            outputOffset = result.nextOffset ?? outputOffset;
            output.scrollTop = output.scrollHeight;

            if (result.running === false) {
                finalExecutionResult = result;
                terminal.terminalText.textContent =
        terminal.terminalText.textContent.replace(
            "Execution: RUNNING",
            "Execution: COMPLETED"
        );

                break;
            }
        }

        if (actionId !== currentActionId || !sourceIsUnchanged(source)) return;

        if (terminal.inputField) terminal.inputField.disabled = true;

        if (finalExecutionResult) {
            const exitCode = finalExecutionResult.exitCode ??
                finalExecutionResult.code ?? finalExecutionResult.returnCode;
            if (typeof exitCode === "number") {
                appendOutputLine(terminal.terminalText,
                    `\nExecution: ${exitCode === 0 ? "COMPLETED" : "FAILED"} (Exit code: ${exitCode})`);
            } else {
                appendOutputLine(terminal.terminalText, "\nExecution: COMPLETED");
            }
            if (finalExecutionResult.runtimeError) {
                appendOutputLine(terminal.terminalText, finalExecutionResult.runtimeError);
            }
            if (Array.isArray(finalExecutionResult.warnings) && finalExecutionResult.warnings.length) {
                appendOutputLine(terminal.terminalText, "Runtime/compiler warnings:");
                finalExecutionResult.warnings.forEach(warning => appendOutputLine(terminal.terminalText, warning));
            }
        } else if (pollingFailed) {
            appendOutputLine(terminal.terminalText, "Execution status: UNKNOWN (output polling failed)");
        }

    } catch (error) {
        console.error("CompileX compile error:", error);
        if (actionId === currentActionId && sourceIsUnchanged(source)) {
            terminal.terminalText.textContent =
                "Compilation/Execution request failed.\n\n" +
                (error.message || "Could not connect to the CompileX backend.");
        }
    } finally {
        if (actionId === currentActionId) {
            activeSessionId = null;
            setActionBusy("compile", false);
        }
    }
});

// ANALYZE: run only the compiler analysis pipeline. It never starts program execution.
analyzeBtn.addEventListener("click", async () => {
    if (!editorReady || !editor) {
        showOutput("The code editor is still loading. Please wait.", "error");
        return;
    }

    const source = getCurrentSource();
    if (!["c", "cpp", "java"].includes(source.language)) {
        showOutput("Invalid programming language selected.", "error");
        return;
    }
    if (!source.code.trim()) {
        showOutput("Please write some code before analysis.", "error");
        return;
    }

    const actionId = ++currentActionId;
    setActionBusy("analyze", true);
    resetPhases();
    [
        "lexicalStatus", "syntaxStatus", "astStatus", "symbolStatus",
        "semanticStatus", "optimizationStatus", "codeGenerationStatus"
    ].forEach(id => setStatus(id, "Analyzing..."));
    setIntermediateStatus("Analyzing...");

    try {
        const response = await fetch("/api/analyze", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(source)
        });
        const analysisResult = await response.json();

        if (actionId !== currentActionId || !sourceIsUnchanged(source)) return;

        if (!response.ok) {
            const message = analysisResult.message || analysisResult.error || "Compiler analysis request failed.";
            setPhase("lexicalResult", message);
            setStatus("lexicalStatus", "Analysis request failed", false);
            return;
        }

        window.renderAllPhases(analysisResult, source.language);
        

    } catch (error) {
        console.error("CompileX analysis error:", error);
        if (actionId === currentActionId && sourceIsUnchanged(source)) {
            const message = error.message || "Could not connect to the CompileX backend.";
            setPhase("lexicalResult", message);
            setStatus("lexicalStatus", "Backend connection failed", false);
            
        }
    } finally {
        if (actionId === currentActionId) {
            setActionBusy("analyze", false);
        }
    }
});

// INITIAL STATE
// ==========================================

resetPhases();



/* ===== PHASE 04 / 05 / 06 UI (Symbol Table, Semantic, TAC) ===== */
(function () {
"use strict";
const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const box = (icon, title, body) => `<section class="px-box"><div class="px-title"><span class="px-ico">${icon}</span>${title}</div>${body}</section>`;
const good = t => `<div class="px-good"><span class="px-check">&#10003;</span>${esc(t)}</div>`;
const bad = t => `<div class="px-badbar"><span class="px-check px-x">&#10005;</span>${esc(t)}</div>`;
function setDesc(el, text) { const p = el.closest(".phase-content")?.querySelector("p"); if (p && text) p.textContent = text; }
function walk(n, fn) {
    if (!n || typeof n !== "object") return;
    if (Array.isArray(n)) { n.forEach(x => walk(x, fn)); return; }
    if (n.type) fn(n);
    for (const k in n) { const v = n[k]; if (v && typeof v === "object") walk(v, fn); }
}
function exprText(n) {
    if (!n) return "";
    switch (n.type) {
        case "Literal": return String(n.value);
        case "Identifier": return n.name;
        case "BinaryExpression": return exprText(n.left) + " " + n.operator + " " + exprText(n.right);
        case "UnaryExpression": return n.operator + exprText(n.argument);
        case "CallExpression": return exprText(n.callee) + "(" + (n.arguments || []).map(exprText).join(", ") + ")";
        case "MemberExpression": return exprText(n.object) + "." + n.property;
        case "IndexExpression": return exprText(n.object) + "[" + exprText(n.index) + "]";
        default: return n.type || "";
    }
}
function exprType(n, t) {
    if (!n) return "unknown";

    if (n.type === "Literal") {
        return ({
            INTEGER_LITERAL: "int",
            FLOAT_LITERAL: "float",
            STRING_LITERAL: "string",
            CHAR_LITERAL: "char",
            BOOLEAN_LITERAL: "bool"
        })[n.literalType] || "unknown";
    }

    if (n.type === "Identifier") {
        const cppTypes = {
            cout: "ostream",
            cerr: "ostream",
            clog: "ostream",
            cin: "istream",
            endl: "stream_manipulator",
            flush: "stream_manipulator"
        };

        return cppTypes[n.name] || t[n.name] || "unknown";
    }

    if (n.type === "BinaryExpression") {
        const l = exprType(n.left, t);
        const r = exprType(n.right, t);

        if (["<<", ">>"].includes(n.operator)) {
            if (l === "ostream") return "ostream";
            if (l === "istream") return "istream";
            return l;
        }

        if (["==", "!=", "<", ">", "<=", ">=", "&&", "||"].includes(n.operator)) {
            return "bool";
        }

        return (l === "double" || r === "double")
            ? "double"
            : (l === "float" || r === "float")
                ? "float"
                : l;
    }

    return "unknown";
}
function collect(ast) {
    const i = { firstDecl: null, lastDecl: null, firstReturn: null, init: {}, initByLocation: {}, binaries: [], binaryDeclarations: [] };
    walk(ast, n => {
        if (n.type === "VariableDeclarator") {
            if (i.firstDecl == null) i.firstDecl = n.line;
            i.lastDecl = n.line;
            if (n.initializer) {
                i.init[n.name] = exprText(n.initializer);
                i.initByLocation[`${n.name}:${n.line ?? ""}:${n.column ?? ""}`] = exprText(n.initializer);
                if (n.initializer.type === "BinaryExpression") {
                    i.binaryDeclarations.push({
                        expression: n.initializer,
                        line: n.line,
                        column: n.column
                    });
                }
            }
        }
        if (n.type === "ReturnStatement" && i.firstReturn == null) i.firstReturn = n.line;
        if (n.type === "BinaryExpression") i.binaries.push(n);
    });
    return i;
}const last = () => window.__compilexLast || {};

window.renderSymbolTable = function (st) {
    const el = document.getElementById("symbolResult"); if (!el) return;
    if (!st) { el.textContent = "Symbol table generation was not completed."; setStatus("symbolStatus", "Not completed", false); return; }

    const ok = !!st.success;
    const skipped = !ok && typeof st.message === "string" && st.message.toLowerCase().includes("skipped");
    setStatus("symbolStatus", skipped ? "Skipped" : ok ? "Analysis Successful" : "Errors Found", ok);
    setDesc(el, skipped ? st.message : ok ? "Symbol table generated successfully." : "Symbol table generation found errors.");

    const info = collect(last().ast), symbols = st.symbols || [];

    const rows = symbols.map(s => {
        const value = s.kind === "Function"
            ? (s.parameterCount != null ? `Parameters: ${s.parameterCount}` : "")
            : s.kind === "Parameter"
                ? ""
                : (info.initByLocation[`${s.name}:${s.line ?? ""}:${s.column ?? ""}`] || "-");

        const scope = s.scopeName || (s.scope === 0 ? "Global" : "Local");
        const location = `Line ${s.line ?? "-"}, Column ${s.column ?? "-"}`;
        const details = [s.kind || "-", value, location]
            .filter(part => part)
            .join(" | ");

        return `<tr>
            <td>${esc(s.name)}</td>
            <td>${esc(s.dataType || "unknown")}</td>
            <td>${esc(scope)}</td>
            <td>${esc(details)}</td>
        </tr>`;
    }).join("") || `<tr><td colspan="4">No symbols found.</td></tr>`;

    const errs = (st.errors || []).map(e =>
        `<div>${esc(e.message || "Unknown symbol table error")} (Line ${esc(e.line ?? "-")}, Column ${esc(e.column ?? "-")})</div>`
    ).join("");

    el.innerHTML = `<div class="px-report">
        ${box("&#9638;", "Symbol Table", `<div class="px-scroll"><table class="px-table"><tr><th>Name</th><th>Type</th><th>Scope</th><th>Value / Info</th></tr>${rows}</table></div>`)}
        ${box("&#9673;", "Symbol Statistics", `<div class="px-stats"><span>Total Symbols : ${Number(st.totalSymbols ?? symbols.length)}</span><span>Variables : ${symbols.filter(s => s.kind === "Variable").length}</span><span>Functions : ${symbols.filter(s => s.kind === "Function").length}</span><span>Scopes : ${Number(st.scopes ?? 0)}</span><span>Errors : ${Number(st.totalErrors ?? (st.errors || []).length)}</span></div>`)}
        ${skipped ? `<div>${esc(st.message)}</div>` : ok ? good("Symbol table is ready.") : bad("Symbol table has errors.") + `<div class="px-errors">${errs}</div>`}</div>`;
};
const CHECKS = [
    { name: "Variable Declaration", types: ["DuplicateDeclaration", "UnknownClass"], line: i => i.firstDecl },
    { name: "Type Compatibility", types: ["TypeMismatch", "ArgumentCountMismatch", "ConstructorArgumentMismatch", "ConstructorArgumentCountMismatch", "ConstructorTypeMismatch", "InvalidArrayIndex"], line: i => i.lastDecl },
    { name: "Scope Validation", types: ["UndeclaredIdentifier", "UndeclaredFunction", "UndeclaredMember", "PrivateMemberAccess", "ProtectedMemberAccess", "NotCallable"], line: i => i.lastDecl },
    { name: "Return Type Validation", types: ["ReturnTypeMismatch", "MissingReturnValue", "UnexpectedReturnValue"], line: i => i.firstReturn }
];
window.renderSemantic = function (sem) {
    const el = document.getElementById("semanticResult"); if (!el) return;
    if (!sem) { el.textContent = "Semantic analysis was not completed."; setStatus("semanticStatus", "Not completed", false); return; }

    const L = last(), ok = !!sem.success, errors = sem.errors || [], skipped = !ok && errors.length === 0;
    setStatus("semanticStatus", ok ? "Analysis Successful" : (skipped ? "Skipped" : "Errors Found"), ok);
    setDesc(el, ok ? "Semantic checks completed." : (skipped ? (sem.message || "Semantic analysis skipped.") : "Semantic checks found errors."));

    if (skipped) {
        el.innerHTML = `<div class="px-report">${bad(sem.message || "Semantic analysis skipped.")}</div>`;
        return;
    }

    const info = collect(L.ast), types = {};
    ((L.symbolTable || {}).symbols || []).forEach(s => { types[s.name] = s.dataType; });

    const rows = CHECKS.map(c => {
        const f = errors.filter(e => c.types.includes(e.type)), pass = f.length === 0;
        const line = pass ? (c.line(info) ?? "-") : (f[0].line ?? "-");
        return `<tr><td>${pass ? '<span class="px-check">&#10003;</span>' : '<span class="px-check px-x">&#10005;</span>'}${c.name}</td><td class="${pass ? "px-pass" : "px-fail"}">${pass ? "Passed" : "Failed"}</td><td>${esc(line)}</td></tr>`;
    }).join("");

    const exprBody = info.binaries.length
        ? info.binaries.map(b => {
            const directExpressionError = errors.some(e =>
                e.type === "TypeMismatch" &&
                Number(e.line) === Number(b.line) &&
                Number(e.column) === Number(b.column)
            );

            const declarationTypeError = info.binaryDeclarations.some(d =>
                d.expression === b &&
                errors.some(e =>
                    e.type === "TypeMismatch" &&
                    Number(e.line) === Number(d.line) &&
                    Number(e.column) === Number(d.column)
                )
            );

            const expressionTypeError = directExpressionError || declarationTypeError;

            const displayedExprType = expressionTypeError
                ? "Invalid (Type Mismatch)"
                : exprType(b, types);

            return `<div class="px-expr">Expression : <b>${esc(exprText(b))}</b> &nbsp;&rarr;&nbsp; Result Type : <b>${esc(displayedExprType)}</b></div>`;
        }).join("")
        : `<div class="px-expr">No binary expression found.</div>`;

    const errList = errors.length
        ? `<div class="px-errors">${errors.map(e => `<div>${esc(e.type || "SemanticError")}: ${esc(e.message || "Unknown semantic error")} (Line ${esc(e.line ?? "-")}, Column ${esc(e.column ?? "-")})</div>`).join("")}</div>`
        : "";

    el.innerHTML = `<div class="px-report">
        ${box("&#9638;", "Semantic Checking Report", `<div class="px-scroll"><table class="px-table"><tr><th>Check</th><th>Result</th><th>Line</th></tr>${rows}</table></div>`)}
        ${box("&#9879;", "Expression Type Checking", exprBody)}
        ${ok ? good("No semantic errors found.") : bad(Number(sem.totalErrors ?? errors.length) + " semantic error(s) found.") + errList}</div>`;
};
function hl(line) {
    let out = "", li = 0, m; const re = /("(?:[^"\\]|\\.)*")|(\b\d+\b)/g;
    while ((m = re.exec(line))) { out += esc(line.slice(li, m.index)) + (m[1] ? `<span class="px-s">${esc(m[1])}</span>` : `<span class="px-n">${m[2]}</span>`); li = re.lastIndex; }
    return out + esc(line.slice(li));
}
window.renderIntermediate = function (ic) {
    const el = document.getElementById("intermediateResult"); if (!el) return;
    if (!ic) { el.textContent = "Intermediate code generation was not completed."; setIntermediateStatus("Not completed", false); return; }

    const ok = !!ic.success;
    setIntermediateStatus(ok ? "Code Generated" : "Generation failed", ok);
    setDesc(el, ok ? "Three-Address Code (TAC) generated successfully." : (ic.message || "Intermediate code generation failed."));

    if (!ok) {
        el.innerHTML = `<div class="px-report">${bad(ic.message || "Intermediate code generation failed.")}</div>`;
        return;
    }

    const lines = (ic.instructions || []).slice();
    if (lines.length && lines[0] === "") lines.shift();

    const code = lines.map((t, i) =>
        `<div class="px-line"><span class="px-ln">${i + 1}</span><span>${hl(t) || "&nbsp;"}</span></div>`
    ).join("");

    const instructionCount = Number(ic.totalInstructions ?? lines.filter(t => t.trim() !== "").length);

    el.innerHTML = `<div class="px-report">${box("&lt;/&gt;", "Generated TAC Code", `<div class="px-code">${code}</div><div class="px-info"><span class="px-i">i</span>Language: ${esc(ic.language || "Unknown")} &nbsp;|&nbsp; Total Instructions: ${instructionCount} &nbsp;|&nbsp; Temp Variables: ${Number(ic.totalTemporaries ?? 0)} &nbsp;|&nbsp; Labels: ${Number(ic.totalLabels ?? 0)}</div>`)}</div>`;
};
window.renderOptimization = function (opt) {
    const el = document.getElementById("optimizationResult");
    if (!el) return;

    if (!opt) {
        el.textContent = "Code optimization was not completed.";
        setStatus("optimizationStatus", "Not completed", false);
        return;
    }

    const ok = !!opt.success;
    const skipped = !ok && (
        opt.skipped ||
        /skip|not generated|not completed/i.test(opt.message || "")
    );

    setStatus(
        "optimizationStatus",
        ok ? "Optimization Successful" : (skipped ? "Skipped" : "Optimization failed"),
        ok
    );

    setDesc(
        el,
        ok
            ? "Intermediate code optimization completed successfully."
            : (opt.message || "Intermediate code optimization could not be completed.")
    );

    if (!ok) {
        el.innerHTML = `<div class="px-report">${bad(opt.message || "Optimization could not be completed.")}</div>`;
        return;
    }

    const lines = Array.isArray(opt.instructions)
        ? opt.instructions.slice()
        : String(opt.code || "").split("\n");

    if (lines.length && lines[0] === "") lines.shift();

    const code = lines.map((line, i) =>
        `<div class="px-line"><span class="px-ln">${i + 1}</span><span>${hl(String(line ?? "")) || "&nbsp;"}</span></div>`
    ).join("");

    const stats = opt.optimizations && typeof opt.optimizations === "object"
        ? opt.optimizations
        : {};

    const statRows = Object.entries(stats).map(([name, value]) => {
        const label = name.replace(/([A-Z])/g, " $1");
        return `<span>${esc(label)} : ${Number(value) || 0}</span>`;
    }).join("");

    const original = Number(opt.originalInstructions ?? 0);
    const total = Number(opt.totalInstructions ?? lines.filter(x => String(x).trim() !== "").length);
    const saved = Number(opt.totalOptimizations ?? 0);

    el.innerHTML = `<div class="px-report">
        ${box("&lt;/&gt;", "Optimized Intermediate Code", `<div class="px-code">${code || '<div class="px-line">No instructions generated.</div>'}</div>
        <div class="px-info"><span class="px-i">i</span>Language: ${esc(opt.language || "Unknown")} &nbsp;|&nbsp; Original Instructions: ${original} &nbsp;|&nbsp; Optimized Instructions: ${total}</div>`)}
        ${box("&#9638;", "Optimization Statistics", `<div class="px-stats">
            <span>Total Optimizations : ${saved}</span>
            ${statRows || "<span>No optimization details reported.</span>"}
        </div>`)}
        ${good("Intermediate code optimization completed.")}
    </div>`;
};

window.renderCodeGeneration = function (cg) {
    const el = document.getElementById("codeGenerationResult");
    if (!el) return;

    if (!cg) {
        el.textContent = "Target code generation was not completed.";
        setStatus("codeGenerationStatus", "Not completed", false);
        return;
    }

    const unsupported = Array.isArray(cg.unsupportedInstructions)
        ? cg.unsupportedInstructions
        : (Array.isArray(cg.unsupported) ? cg.unsupported : []);

    const unsupportedCount = Number(
        cg.totalUnsupported ?? unsupported.length
    ) || 0;

    const ok = !!cg.success;

    setStatus(
        "codeGenerationStatus",
        ok
            ? (unsupportedCount > 0 ? "Generated with Unsupported Instructions" : "Code Generated")
            : "Generation failed",
        ok && unsupportedCount === 0
    );

    setDesc(
        el,
        ok
            ? "Educational target instructions generated for the CompileX Register Machine."
            : (cg.message || "Target code generation failed.")
    );

    if (!ok) {
        el.innerHTML = `<div class="px-report">${bad(cg.message || "Target code generation failed.")}</div>`;
        return;
    }

    const lines = Array.isArray(cg.instructions)
        ? cg.instructions.slice()
        : String(cg.code || "").split("\n");

    if (lines.length && lines[0] === "") lines.shift();

    const code = lines.map((line, i) =>
        `<div class="px-line"><span class="px-ln">${i + 1}</span><span>${hl(String(line ?? "")) || "&nbsp;"}</span></div>`
    ).join("");

    const unsupportedRows = unsupported.map((item, i) => {
        let detail = item;

        if (item && typeof item === "object") {
            detail = item.message || item.instruction || JSON.stringify(item);
        }

        return `<div>${i + 1}. ${esc(detail)}</div>`;
    }).join("");

    const instructionCount = Number(
        cg.totalInstructions ?? lines.filter(x => String(x).trim() !== "").length
    );

    const unsupportedReport = unsupportedCount > 0
        ? box("&#9888;", "Unsupported Instructions", `<div class="px-errors">${unsupportedRows || `<div>${unsupportedCount} unsupported instruction(s) reported.</div>`}</div>`)
        : good("All generated instructions are supported by the educational target.");

    el.innerHTML = `<div class="px-report">
        ${box("&lt;/&gt;", "CompileX Educational Register Machine", `<div class="px-code">${code || '<div class="px-line">No target instructions generated.</div>'}</div>
        <div class="px-info"><span class="px-i">i</span>Target: ${esc(cg.target || "CompileX Educational Register Machine")} &nbsp;|&nbsp; Total Instructions: ${instructionCount} &nbsp;|&nbsp; Unsupported: ${unsupportedCount}</div>`)}
        ${unsupportedReport}
    </div>`;
};
const origAll = window.renderAllPhases;
window.renderAllPhases = function (result, language) { window.__compilexLast = result; return origAll.apply(this, arguments); };
})();











