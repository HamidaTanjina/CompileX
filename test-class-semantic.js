const lexer = require("./server/analyzers/lexer").tokenize;
const parser = require("./server/analyzers/parser").parseSyntax;
const symbolTable = require("./server/analyzers/symbolTable").generateSymbolTable;
const semantic = require("./server/analyzers/semantic").analyzeSemantics;

const code = `
class Box {
public:
    int value;

    int getValue() {
        return value;
    }
};

int main() {
    Box box;
    box.value = 10;
    int result = box.getValue();
    return 0;
}
`;

const language = "cpp";

const lex = lexer(code, language);
console.log("LEXER:", lex.success ? "PASS" : "FAIL", lex.errors);

const parsed = parser(lex.tokens, language);
console.log("PARSER:", parsed.success ? "PASS" : "FAIL", parsed.errors);

if (!lex.success || !parsed.success) process.exit(1);

const symbols = symbolTable(parsed.ast);
console.log("SYMBOL TABLE:", symbols.success ? "PASS" : "FAIL", symbols.errors);

const result = semantic(parsed.ast, symbols, language);
console.log("SEMANTIC:", result.success ? "PASS" : "FAIL");
console.log("TOTAL ERRORS:", result.totalErrors);
console.log(JSON.stringify(result.errors, null, 2));
