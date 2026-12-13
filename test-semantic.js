const lexer = require("./server/analyzers/lexer").tokenize;
const parser = require("./server/analyzers/parser").parseSyntax;
const symbolTable = require("./server/analyzers/symbolTable").generateSymbolTable;
const semantic = require("./server/analyzers/semantic").analyzeSemantics;

const code = `
#include <iostream>
using namespace std;

int main() {
    int a = 10;
    int b = 20;
    int sum = a + b;

    cout << "Sum = " << sum << endl;

    return 0;
}
`;

const language = "cpp";

try {
    const lex = lexer(code, language);
    console.log("\nLEXER:", lex.success ? "PASS" : "FAIL");

    if (!lex.success) {
        console.log(lex.errors);
        process.exit(1);
    }

    const parsed = parser(lex.tokens, language);
    console.log("PARSER:", parsed.success ? "PASS" : "FAIL");

    if (!parsed.success) {
        console.log(parsed.errors);
        process.exit(1);
    }

    const symbols = symbolTable(parsed.ast);
    console.log("SYMBOL TABLE:", symbols.success ? "PASS" : "FAIL");
    console.log("SYMBOL COUNT:", symbols.totalSymbols);

    const result = semantic(parsed.ast, symbols, language);

    console.log("\nSEMANTIC ANALYSIS:", result.success ? "PASS" : "FAIL");
    console.log("TOTAL ERRORS:", result.totalErrors);
    console.log("ERROR DETAILS:", JSON.stringify(result.errors, null, 2));

} catch (error) {
    console.error("\nTEST CRASHED:", error.stack);
    process.exit(1);
}