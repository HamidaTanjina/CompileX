const lexer = require("./server/analyzers/lexer").tokenize;
const parser = require("./server/analyzers/parser").parseSyntax;
const symbolTable = require("./server/analyzers/symbolTable").generateSymbolTable;
const semantic = require("./server/analyzers/semantic").analyzeSemantics;

const code = `
class Parent {
protected:
    int value;
};

class Child : public Parent {
public:
    int getValue() {
        return value;
    }
};

int main() {
    Child obj;
    int result = obj.getValue();
    return 0;
}
`;

const language = "cpp";
const lex = lexer(code, language);
const parsed = parser(lex.tokens, language);
const symbols = symbolTable(parsed.ast);
const result = semantic(parsed.ast, symbols, language);

console.log("LEXER:", lex.success);
console.log("PARSER:", parsed.success);
console.log("SEMANTIC:", result.success);
console.log("ERRORS:", JSON.stringify(result.errors, null, 2));
