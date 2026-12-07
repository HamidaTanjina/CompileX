
const MODIFIERS = new Set([
    "public", "private", "protected", "static", "final",
    "const", "volatile", "extern", "register", "auto",
    "abstract", "synchronized", "native", "transient",
    "virtual", "inline", "override"
]);

const TYPES = new Set([
    "void", "int", "float", "double", "char", "bool",
    "boolean", "byte", "short", "long", "string",
    "String", "unsigned", "signed", "wchar_t", "auto"
]);

const BINARY_PRECEDENCE = {
    "=": 1, "+=": 1, "-=": 1, "*=": 1, "/=": 1, "%=": 1,
    "||": 2,
    "&&": 3,
    "|": 4,
    "^": 5,
    "&": 6,
    "==": 7, "!=": 7,
    "<": 8, ">": 8, "<=": 8, ">=": 8,
    "<<": 9, ">>": 9,
    "+": 10, "-": 10,
    "*": 11, "/": 11, "%": 11
};

class Parser {
    constructor(tokens, language) {
       this.tokens = tokens.filter(token => token.type !== "COMMENT");

        this.language = language;
        this.position = 0;
        this.errors = [];
        this.trace = [];
        this.traceLimit = 3000;
        this.traceTruncated = false;

        const parserRules = Object.getOwnPropertyNames(Parser.prototype)
            .filter(name => name === "parse" || /^parse[A-Z]/.test(name));

        for (const ruleName of parserRules) {
            const original = this[ruleName];

            this[ruleName] = (...args) => {
                const startToken = this.current();
                this.addTrace("ENTER RULE", ruleName, startToken, `Starting ${ruleName}.`);

                try {
                    const result = original.apply(this, args);
                    const resultDetail =
                        result === undefined ? "Completed." :
                        result === null ? "Returned null." :
                        Array.isArray(result) ? `Returned ${result.length} item(s).` :
                        result && typeof result === "object"
                            ? result.type
                                ? `Created ${result.type}.`
                                : `Returned object with ${Object.keys(result).length} field(s).`
                            : typeof result === "string"
                                ? `Returned "${result}".`
                                : `Returned ${String(result)}.`;

                    this.addTrace(
                        "EXIT RULE",
                        ruleName,
                        this.current(),
                        resultDetail
                    );
                    return result;
                } catch (error) {
                    this.addTrace("RULE ERROR", ruleName, this.current(), error.message);
                    throw error;
                }
            };
        }
    }

    addTrace(action, rule, token = this.current(), detail = "") {
        if (this.trace.length >= this.traceLimit) {
            if (!this.traceTruncated) {
                this.traceTruncated = true;
                this.trace[this.traceLimit - 1] = {
                    step: this.traceLimit,
                    action: "TRACE LIMIT",
                    rule: "Parser",
                    token: "",
                    line: token.line || 1,
                    column: token.column || 1,
                    detail: "Trace limited to 3000 entries."
                };
            }
            return;
        }

        this.trace.push({
            step: this.trace.length + 1,
            action,
            rule,
            token: String(token.value ?? token.lexeme ?? "EOF"),
            line: token.line || 1,
            column: token.column || 1,
            detail: String(detail || "")
        });
    }

    current() {
        return this.tokens[this.position] || {
            type: "EOF",
            value: "EOF",
            line: this.tokens.length
                ? this.tokens[this.tokens.length - 1].line
                : 1,
            column: 1
        };
    }

    previous() {
        return this.tokens[this.position - 1];
    }

    value() {
        return String(this.current().value ?? this.current().lexeme ?? "");
    }

    at(value) {
        return this.value() === value;
    }

    type() {
        return this.current().type;
    }

    advance() {
        const token = this.current();

        this.addTrace("CONSUME TOKEN", "advance", token);

        if (this.position < this.tokens.length) {
            this.position++;
        }
        return this.previous();
    }

    match(...values) {
        if (values.includes(this.value())) {
            this.advance();
            return true;
        }
        return false;
    }

    expect(value, message) {
        const token = this.current();

        if (this.match(value)) {
            this.addTrace("MATCH EXPECTED", "expect", token, `Matched '${value}'.`);
            return true;
        }

        this.addTrace("EXPECTED TOKEN", "expect", token, `Expected '${value}'.`);
        this.error(message || `Expected '${value}'.`);
        return false;
    }

    error(message) {
        const token = this.current();

        this.addTrace("SYNTAX ERROR", "error", token, message);

        this.errors.push({
            message,
            line: token.line || 1,
            column: token.column || 1,
            found: token.value ?? token.lexeme ?? "EOF"
        });
    }

    isIdentifier() {
        return this.type() === "IDENTIFIER";
    }


isTypeStart() {
    if (
        this.at("struct") &&
        this.tokens[this.position + 1]?.type === "IDENTIFIER"
    ) return true;

    if (TYPES.has(this.value())) return true;

    if (MODIFIERS.has(this.value())) return true;

    // Support user-defined types, including pointers and references:
    // Student student;
    // Animal* animal;
    // Animal& animal;
    if (this.isIdentifier()) {
        let lookAhead = this.position + 1;

        // Skip pointer and reference symbols.
        while (
            ["*", "&", "&&"].includes(
                this.tokens[lookAhead]?.value
            )
        ) {
            lookAhead++;
        }

        if (
            this.tokens[lookAhead]?.type === "IDENTIFIER"
        ) {
            return true;
        }
    }

    return false;
}

    skipModifiers() {
        while (MODIFIERS.has(this.value())) {
            this.advance();
        }
    }

    parse() {
        const declarations = [];

        while (this.type() !== "EOF") {
            const start = this.position;

            try {
                this.skipModifiers();

                if (this.type() === "EOF") break;

                declarations.push(this.parseTopLevel());
            } catch (error) {
                this.error(error.message);
                this.synchronize();
            }

            if (this.position === start) {
                this.advance();
            }
        }
      if (this.language === "cpp") {
    updateAbstractClasses(declarations);
    updateVirtualDispatch(declarations);
}
        if (declarations.length === 0 && this.errors.length === 0) {
            this.error("Empty source file: expected at least one declaration.");
        }

        return {
            success: this.errors.length === 0,
            ast: {
                type: "Program",
                language: this.language,
                declarations
            },
            errors: this.errors,
            totalErrors: this.errors.length,
            trace: this.trace,
            traceTruncated: this.traceTruncated,
            traceLimit: this.traceLimit
        };
    }

      parseTopLevel() {
        // Handle C/C++ preprocessor directives.
        if (this.type() === "PREPROCESSOR_DIRECTIVE") {
            const directive = this.advance();

            return {
                type: "PreprocessorDirective",
                value: directive.value
            };
        }

        // Handle C++ using declarations.
        if (this.match("using")) {
            return this.parseUsingDirective();
        }

        if (this.match(";")) {
            return { type: "EmptyDeclaration" };
        }

        if (this.match("class")) {
            return this.parseClass();
        }

        if (this.match("struct")) {
            return this.parseStruct();
        }

        if (this.match("import", "package")) {
            return this.parseImport();
        }

        if (!this.isTypeStart()) {
            this.error("Expected a declaration or function definition.");
            this.synchronize();
            return { type: "InvalidDeclaration" };
        }

        const dataType = this.parseDataType();
        const name = this.expectIdentifier("Expected a declaration name.");

        if (this.at("(")) {
            return this.parseFunction(dataType, name);
        }

        return this.parseVariableDeclaration(dataType, name, true);
    }

    parseDataType() {
        const parts = [];

        while (MODIFIERS.has(this.value())) {
            parts.push(this.advance().value);
        }

        if (this.match("struct")) {
            parts.push("struct");

            if (this.isIdentifier()) {
                parts.push(this.advance().value);
            } else {
                this.error("Expected struct name.");
                parts.push("unknown");
            }
        } else if (this.type() === "IDENTIFIER" || TYPES.has(this.value())) {
            parts.push(this.advance().value);
        } else {
            this.error("Expected a data type.");
            parts.push("unknown");
        }

        while (this.match("*", "&", "&&")) {
            parts.push(this.previous().value);
        }

        while (this.match("[")) {
            this.expect("]", "Expected ']' in array type.");
            parts.push("[]");
        }

        return parts.join(" ");
    }

    expectIdentifier(message) {
        if (this.isIdentifier()) {
            return this.advance().value;
        }

        this.error(message);
        return "unknown";
    }

parseFunction(returnType, name, modifiers = []) {
    const functionToken = this.previous();

    this.expect("(", "Expected '(' after function name.");

    const parameters = [];

    while (!this.at(")") && this.type() !== "EOF") {
        if (this.match("...")) {
            parameters.push({ type: "VariadicParameter" });
            break;
        }

        const parameterType = this.parseDataType();
        let parameterName = "parameter";
        let parameterToken = null;

        if (this.isIdentifier()) {
            parameterToken = this.advance();
            parameterName = parameterToken.value;
        }

        parameters.push({
            type: "Parameter",
            dataType: parameterType,
            name: parameterName,
            line: parameterToken?.line ?? null,
            column: parameterToken?.column ?? null
        });

        if (!this.match(",")) break;
    }

    this.expect(")", "Expected ')' after parameters.");

    // C++ trailing method modifiers
    while (this.match("override", "final", "const", "noexcept")) {
        const modifier = this.previous().value;

        if (!modifiers.includes(modifier)) {
            modifiers.push(modifier);
        }
    }

    // C++ pure virtual function: virtual void sound() = 0;
    if (this.language === "cpp" && this.match("=")) {
        if (this.match("0")) {
            this.expect(";", "Expected ';' after pure virtual function.");

            return {
                type: "FunctionDeclaration",
                name,
                line: functionToken?.line ?? null,
                column: functionToken?.column ?? null,
                returnType,
                parameters,
                modifiers,
                isPureVirtual: true
            };
        }

        this.error("Expected 0 after '=' in pure virtual function.");
        this.synchronize();

        return {
            type: "FunctionDeclaration",
            name,
                line: functionToken?.line ?? null,
                column: functionToken?.column ?? null,
            returnType,
            parameters,
            modifiers,
            isPureVirtual: false
        };
    }

    // Function declaration without a body
    if (this.match(";")) {
        return {
            type: "FunctionDeclaration",
            name,
                line: functionToken?.line ?? null,
                column: functionToken?.column ?? null,
            returnType,
            parameters,
            modifiers,
            isPureVirtual: false
        };
    }

// Normal function definition
const body = this.parseBlock();

return {
    type: "FunctionDeclaration",
    name,
                line: functionToken?.line ?? null,
                column: functionToken?.column ?? null,
    returnType,
    parameters,
    modifiers,
    isPureVirtual: false,
    body
};
}

parseVariableDeclaration(dataType, firstName, topLevel = false) {
    const declarations = [];
    let name = firstName;
let nameToken = this.previous();

    do {
        let arraySize = null;

        while (this.match("[")) {
            if (!this.at("]")) {
                arraySize = this.parseExpression();
            }

            this.expect("]", "Expected ']' after array declaration.");
        }

        let initializer = null;

        // C++ parentheses initialization: Student student(20, 90);
        if (this.language === "cpp" && this.match("(")) {
            const args = [];

            while (!this.at(")") && this.type() !== "EOF") {
                args.push(this.parseExpression());

                if (!this.match(",")) break;
            }

            this.expect(")", "Expected ')' after constructor arguments.");

            initializer = {
                type: "ConstructorCall",
                arguments: args
            };
        }

        // C++ brace initialization: Student student{20, 90};
        else if (this.language === "cpp" && this.match("{")) {
            const args = [];

            while (!this.at("}") && this.type() !== "EOF") {
                args.push(this.parseExpression());

                if (!this.match(",")) break;
            }

            this.expect("}", "Expected '}' after initialization arguments.");

            initializer = {
                type: "ConstructorCall",
                arguments: args,
                initializationStyle: "brace"
            };
        }

        // Normal assignment initialization: int age = 20;
        else if (this.match("=")) {
            initializer = this.parseExpression();
        }

      declarations.push({
    type: "VariableDeclarator",
    name,
    arraySize,
    initializer,
    line: nameToken?.line ?? null,
    column: nameToken?.column ?? null
});

        if (!this.match(",")) break;
name = this.expectIdentifier("Expected variable name.");
nameToken = this.previous();
    } while (true);

    if (!this.match(";")) {
        this.error("Expected ';' after variable declaration.");
        this.synchronize();
    }

    return {
        type: "VariableDeclaration",
        dataType,
        declarations,
        topLevel
    };
}

parseBlock() {
    this.expect("{", "Expected '{' to start block.");

    const statements = [];

    while (!this.at("}") && this.type() !== "EOF") {
        const start = this.position;

        statements.push(this.parseStatement());

        if (this.position === start) {
            this.advance();
        }
    }

    this.expect("}", "Expected '}' to close block.");

    return {
        type: "BlockStatement",
        statements
    };
}

    parseStatement() {
        if (this.at("{")) return this.parseBlock();

        if (this.match(";")) {
            return { type: "EmptyStatement" };
        }

        if (this.match("if")) return this.parseIf();
        if (this.match("while")) return this.parseWhile();
        if (this.match("do")) return this.parseDoWhile();
        if (this.match("for")) return this.parseFor();
        if (this.match("return")) return this.parseReturn();
        if (this.match("break")) return this.parseSimpleStatement("BreakStatement");
        if (this.match("continue")) return this.parseSimpleStatement("ContinueStatement");

        if (this.match("switch")) return this.parseSwitch();

        if (this.isTypeStart()) {
            const dataType = this.parseDataType();
            const name = this.expectIdentifier("Expected variable name.");
            return this.parseVariableDeclaration(dataType, name);
        }

        const expression = this.parseExpression();

        if (!this.match(";")) {
            this.error("Expected ';' after expression.");
            this.synchronize();
        }

        return {
            type: "ExpressionStatement",
            expression
        };
    }

    parseIf() {
        this.expect("(", "Expected '(' after if.");
        const condition = this.parseExpression();
        this.expect(")", "Expected ')' after if condition.");

        const thenBranch = this.parseStatement();
        let elseBranch = null;

        if (this.match("else")) {
            elseBranch = this.parseStatement();
        }

        return {
            type: "IfStatement",
            condition,
            thenBranch,
            elseBranch
        };
    }

    parseWhile() {
        this.expect("(", "Expected '(' after while.");
        const condition = this.parseExpression();
        this.expect(")", "Expected ')' after while condition.");

        return {
            type: "WhileStatement",
            condition,
            body: this.parseStatement()
        };
    }

    parseDoWhile() {
        const body = this.parseStatement();

        this.expect("while", "Expected while after do block.");
        this.expect("(", "Expected '(' after while.");

        const condition = this.parseExpression();

        this.expect(")", "Expected ')' after condition.");
        this.expect(";", "Expected ';' after do-while.");

        return {
            type: "DoWhileStatement",
            body,
            condition
        };
    }

    parseFor() {
        this.expect("(", "Expected '(' after for.");

        let initializer = null;

        if (!this.at(";")) {
            if (this.isTypeStart()) {
                const dataType = this.parseDataType();
                const name = this.expectIdentifier("Expected variable name.");
                initializer = this.parseVariableDeclarationWithoutSemicolon(
                    dataType,
                    name
                );
            } else {
                initializer = this.parseExpression();
            }
        }

        this.expect(";", "Expected ';' after for initializer.");

        let condition = null;

        if (!this.at(";")) {
            condition = this.parseExpression();
        }

        this.expect(";", "Expected ';' after for condition.");

        let update = null;

        if (!this.at(")")) {
            update = this.parseExpression();
        }

        this.expect(")", "Expected ')' after for clauses.");

        return {
            type: "ForStatement",
            initializer,
            condition,
            update,
            body: this.parseStatement()
        };
    }

    parseVariableDeclarationWithoutSemicolon(dataType, firstName) {
        const declarations = [];
        let name = firstName;

        do {
            let initializer = null;

            if (this.match("=")) {
                initializer = this.parseExpression();
            }

            declarations.push({
                type: "VariableDeclarator",
                name,
                initializer
            });

            if (!this.match(",")) break;

            name = this.expectIdentifier("Expected variable name.");
        } while (true);

        return {
            type: "VariableDeclaration",
            dataType,
            declarations
        };
    }
parseReturn() {
    const returnToken = this.previous();
    let argument = null;

    if (!this.at(";")) {
        argument = this.parseExpression();
    }

    this.expect(";", "Expected ';' after return.");

    return {
        type: "ReturnStatement",
        argument,
        line: returnToken.line ?? argument?.line ?? null,
        column: returnToken.column ?? argument?.column ?? null
    };
}


    parseSimpleStatement(type) {
        this.expect(";", `Expected ';' after ${type}.`);
        return { type };
    }

    parseSwitch() {
        this.expect("(", "Expected '(' after switch.");
        const discriminant = this.parseExpression();
        this.expect(")", "Expected ')' after switch expression.");
        this.expect("{", "Expected '{' after switch.");

        const cases = [];

        while (!this.at("}") && this.type() !== "EOF") {
            if (this.match("case")) {
                const test = this.parseExpression();
                this.expect(":", "Expected ':' after case value.");

                const consequent = [];

                while (
                    !this.at("case") &&
                    !this.at("default") &&
                    !this.at("}") &&
                    this.type() !== "EOF"
                ) {
                    consequent.push(this.parseStatement());
                }

                cases.push({ test, consequent });
            } else if (this.match("default")) {
                this.expect(":", "Expected ':' after default.");

                const consequent = [];

                while (
                    !this.at("case") &&
                    !this.at("}") &&
                    this.type() !== "EOF"
                ) {
                    consequent.push(this.parseStatement());
                }

                cases.push({ test: null, consequent });
            } else {
                this.error("Expected case, default, or '}' inside switch.");
                this.synchronize();
            }
        }

        this.expect("}", "Expected '}' after switch.");

        return {
            type: "SwitchStatement",
            discriminant,
            cases
        };
    }



parseClass() {
    const name = this.expectIdentifier("Expected class name.");

    let superClass = null;
    let inheritanceAccess = null;
    const superClasses = [];

    // Java inheritance
    if (this.match("extends")) {
        superClass = this.expectIdentifier(
            "Expected parent class name."
        );

        superClasses.push({
            name: superClass,
            access: null
        });
    }

    // C++ single or multiple inheritance
    else if (this.match(":")) {
        do {
            let access = null;

            if (this.match("public", "private", "protected")) {
                access = this.previous().value;
            }

            const parentName = this.expectIdentifier(
                "Expected parent class name."
            );

            superClasses.push({
                name: parentName,
                access
            });

            if (superClass === null) {
                superClass = parentName;
                inheritanceAccess = access;
            }

        } while (this.match(","));
    }

    this.expect("{", "Expected '{' after class name.");

   const members = [];

// C++ class members are private by default.
// Java members without an access modifier are package-private.
let currentAccess = this.language === "cpp"
    ? "private"
    : "package-private";

    while (!this.at("}") && this.type() !== "EOF") {

if (
    ["public", "private", "protected"].includes(this.value()) &&
    this.tokens[this.position + 1]?.value === ":"
) {
    currentAccess = this.advance().value;
    this.advance();
    continue;
}
        const start = this.position;

        // Capture member modifiers before the return type
        const memberModifiers = [];

        while (MODIFIERS.has(this.value())) {
            memberModifiers.push(this.advance().value);
        }

        if (this.match(";")) {
            continue;
        }

        // Constructor detection
        if (
            this.at(name) &&
            this.tokens[this.position + 1]?.value === "("
        ) {
            const constructorName = this.advance().value;

          const constructor = this.parseConstructor(constructorName);

constructor.access = currentAccess;

members.push(constructor);

            continue;
        }

        if (!this.isTypeStart()) {
            this.error("Expected a class member declaration.");
            this.synchronize();
        } else {
            const dataType = this.parseDataType();

            const memberName = this.expectIdentifier(
                "Expected member name."
            );

            // Method declaration
            if (this.at("(")) {
              const method = this.parseFunction(
    dataType,
    memberName,
    memberModifiers
);

method.access = this.language === "java"
    ? (
        memberModifiers.find(modifier =>
            ["public", "private", "protected"].includes(modifier)
        ) || "package-private"
    )
    : currentAccess;

members.push(method);
            }

            // Field declaration
            else {
              const field = this.parseVariableDeclaration(
    dataType,
    memberName
);

field.access = this.language === "java"
    ? (
        memberModifiers.find(modifier =>
            ["public", "private", "protected"].includes(modifier)
        ) || "package-private"
    )
    : currentAccess;

members.push(field);
            }
        }

        if (this.position === start) {
            this.advance();
        }
    }

    this.expect("}", "Expected '}' after class body.");
    this.match(";");

   const isAbstract =
    this.language === "cpp" &&
    members.some(member =>
        member.type === "FunctionDeclaration" &&
        member.isPureVirtual === true
    );

return {
    type: "ClassDeclaration",
    name,
    superClass,
    inheritanceAccess,
    superClasses,
    members,
    isAbstract
};
}




parseConstructor(name) {
    const constructorToken = this.previous();

    this.expect("(", "Expected '(' after constructor name.");

    const parameters = [];

    while (!this.at(")") && this.type() !== "EOF") {
        const parameterType = this.parseDataType();
        let parameterName = "parameter";
        let parameterToken = null;

        if (this.isIdentifier()) {
            parameterToken = this.advance();
            parameterName = parameterToken.value;
        }

        parameters.push({
            type: "Parameter",
            dataType: parameterType,
            name: parameterName,
            line: parameterToken?.line ?? null,
            column: parameterToken?.column ?? null
        });

        if (!this.match(",")) break;
    }

    this.expect(")", "Expected ')' after constructor parameters.");

    const body = this.parseBlock();

    return {
        type: "ConstructorDeclaration",
        name,
        line: constructorToken?.line ?? null,
        column: constructorToken?.column ?? null,
        parameters,
        body
    };
}

    parseStruct() {
        const name = this.expectIdentifier("Expected structure name.");
        this.expect("{", "Expected '{' after structure name.");

        const members = [];

        while (!this.at("}") && this.type() !== "EOF") {
// Support C++ access specifiers: public:, private:, protected:
if (this.match("public", "private", "protected")) {
    this.expect(":", "Expected ':' after access specifier.");
    continue;
}

const start = this.position;
this.skipModifiers();

            const dataType = this.parseDataType();
            const memberName = this.expectIdentifier("Expected member name.");

            members.push(this.parseVariableDeclaration(dataType, memberName));

            if (this.position === start) this.advance();
        }

        this.expect("}", "Expected '}' after structure.");
        this.match(";");

        return {
            type: "StructDeclaration",
            name,
            members
        };
    }
    parseUsingDirective() {
        const isNamespace = this.match("namespace");
        const parts = [];

        while (!this.at(";") && this.type() !== "EOF") {
            parts.push(this.advance().value);
        }

        this.expect(";", "Expected ';' after using declaration.");

        return {
            type: isNamespace
                ? "UsingDirective"
                : "UsingDeclaration",
            isNamespace,
            name: parts.join("")
        };
    }
    parseImport() {
        const parts = [];

        while (!this.at(";") && this.type() !== "EOF") {
            parts.push(this.advance().value);
        }

        this.expect(";", "Expected ';' after import/package declaration.");

        return {
            type: "ImportDeclaration",
            value: parts.join("")
        };
    }


parseExpression(minPrecedence = 1) {
    let left = this.parseUnary();

    while (true) {
        const operator = this.value();
        const precedence = BINARY_PRECEDENCE[operator];

        if (precedence === undefined || precedence < minPrecedence) {
            break;
        }

        const operatorToken = this.current();
        this.advance();

        const right = this.parseExpression(
            operator === "=" ||
            operator.endsWith("=") && precedence === 1
                ? precedence
                : precedence + 1
        );

        left = {
            type: precedence === 1
                ? "AssignmentExpression"
                : "BinaryExpression",
            operator,
            left,
            right,
            line: left.line ?? operatorToken.line ?? null,
            column: left.column ?? operatorToken.column ?? null
        };
    }

    if (minPrecedence === 1 && this.match("?")) {
        const consequent = this.parseExpression();
        this.expect(":", "Expected ':' in conditional expression.");
        const alternate = this.parseExpression();

        left = {
            type: "ConditionalExpression",
            test: left,
            consequent,
            alternate,
            line: left.line ?? null,
            column: left.column ?? null
        };
    }

    return left;
}

    parseUnary() {
        if (this.match("!", "~", "+", "-", "++", "--", "*", "&")) {
            const operatorToken = this.previous();
            const operator = operatorToken.value;

            return {
                type: "UnaryExpression",
                operator,
                argument: this.parseUnary(),
                line: operatorToken.line ?? null,
                column: operatorToken.column ?? null
            };
        }

        return this.parsePostfix();
    }


parsePostfix() {
    let expression = this.parsePrimary();

    while (true) {
        if (this.match("(")) {
            const callToken = this.previous();
            const args = [];

            while (!this.at(")") && this.type() !== "EOF") {
                args.push(this.parseExpression());
                if (!this.match(",")) break;
            }

            this.expect(")", "Expected ')' after function arguments.");

            expression = {
                type: "CallExpression",
                callee: expression,
                arguments: args,
                line: expression.line ?? callToken.line ?? null,
                column: expression.column ?? callToken.column ?? null
            };
        } else if (this.match("[")) {
            const index = this.parseExpression();
            this.expect("]", "Expected ']' after array index.");

            expression = {
                type: "IndexExpression",
                object: expression,
                index,
                line: expression.line ?? null,
                column: expression.column ?? null
            };
        } else if (this.match(".", "->", "::")) {
            const operatorToken = this.previous();
            const operator = operatorToken.value;

            const property = this.expectIdentifier(
                "Expected property or member name."
            );

            const propertyToken = this.previous();

            expression = {
                type: "MemberExpression",
                object: expression,
                property,
                operator,
                line: expression.line ?? operatorToken.line ?? null,
                column: expression.column ?? operatorToken.column ?? null,
                propertyLine: propertyToken.line ?? null,
                propertyColumn: propertyToken.column ?? null
            };
        } else if (this.match("++", "--")) {
            expression = {
                type: "UpdateExpression",
                operator: this.previous().value,
                argument: expression,
                prefix: false,
                line: expression.line ?? null,
                column: expression.column ?? null
            };
        } else {
            break;
        }
    }

    return expression;
}

    parsePrimary() {
        const token = this.current();
        const value = this.value();

        // C++ and Java object creation and array allocation
if (
    ["cpp", "java"].includes(this.language) &&
    this.match("new")
) {
    if (this.type() !== "IDENTIFIER" && !TYPES.has(this.value())) {
        this.error("Expected a type after 'new'.");
        return {
            type: "NewExpression",
            className: "unknown",
            arguments: []
        };
    }

    const allocatedType = this.advance().value;

    // Java array allocation: new int[3], new String[5]
    if (this.match("[")) {
        const size = this.parseExpression();

        this.expect("]", "Expected ']' after array size.");

        return {
            type: "NewExpression",
            className: allocatedType + " []",
            arguments: [size],
            isArray: true
        };
    }

    // Normal object creation: new Student()
    const className = allocatedType;
    const argumentsList = [];

    if (this.match("(")) {
        while (!this.at(")") && this.type() !== "EOF") {
            argumentsList.push(this.parseExpression());

            if (!this.match(",")) break;
        }

        this.expect(")", "Expected ')' after constructor arguments.");
    }

    return {
        type: "NewExpression",
        className,
        arguments: argumentsList
    };
}
        if (this.match("(")) {
            const expression = this.parseExpression();
            this.expect(")", "Expected ')' after expression.");
            return expression;
        }

        if (
            [
                "INTEGER_LITERAL",
                "FLOAT_LITERAL",
                "STRING_LITERAL",
                "CHAR_LITERAL",
                "BOOLEAN_LITERAL",
                "NULL_LITERAL"
            ].includes(token.type)
        ) {
            this.advance();

            return {
                type: "Literal",
                value,
                literalType: token.type,
                line: token.line ?? null,
                column: token.column ?? null
            };
        }

if (
    this.isIdentifier() ||
    TYPES.has(value) ||
    value === "this"
) {
    this.advance();

    return {
        type: "Identifier",
        name: value,
        line: token.line ?? null,
        column: token.column ?? null
    };
}
        this.error("Expected an expression.");
        if (this.type() !== "EOF") this.advance();

        return {
            type: "InvalidExpression"
        };
    }

    synchronize() {
        this.addTrace("ERROR RECOVERY", "synchronize", this.current());
        while (this.type() !== "EOF") {
            if (this.previous()?.value === ";") return;

            if ([
                "int", "float", "double", "char", "void",
                "if", "while", "for", "return", "class",
                "struct", "switch"
            ].includes(this.value())) {
                return;
            }

            this.advance();
        }
    }
}

function updateAbstractClasses(declarations) {
    const classes = new Map();

    for (const declaration of declarations) {
        if (declaration.type === "ClassDeclaration") {
            classes.set(declaration.name, declaration);
        }
    }

    const resolving = new Set();
    const resolved = new Set();

    function getPureVirtualMethods(className) {
        const currentClass = classes.get(className);

        if (!currentClass) return new Map();

        if (resolved.has(className)) {
            return currentClass.unimplementedMethods || new Map();
        }

        // Prevent infinite recursion from circular inheritance.
        if (resolving.has(className)) {
            return new Map();
        }

        resolving.add(className);

        const pending = new Map();

        // Collect pure virtual methods inherited from parent classes.
        for (const parent of currentClass.superClasses || []) {
            const parentMethods = getPureVirtualMethods(parent.name);

            for (const [key, method] of parentMethods) {
                pending.set(key, method);
            }
        }

        // Process methods declared in this class.
        for (const member of currentClass.members || []) {
            if (member.type !== "FunctionDeclaration") {
                continue;
            }

            const key =
                member.name +
                "(" +
                (member.parameters || [])
                    .map(parameter => parameter.dataType)
                    .join(",") +
                ")";

            if (member.isPureVirtual) {
                pending.set(key, member);
            } else if (member.body) {
                pending.delete(key);
            }
        }

        resolving.delete(className);
        resolved.add(className);

        currentClass.unimplementedMethods = pending;
        currentClass.isAbstract = pending.size > 0;

        return pending;
    }

    for (const className of classes.keys()) {
        getPureVirtualMethods(className);
    }

    // Keep internal analysis data out of the displayed AST.
    for (const declaration of declarations) {
        if (declaration.type === "ClassDeclaration") {
            delete declaration.unimplementedMethods;
        }
    }
}

function updateVirtualDispatch(declarations) {
    const classes = new Map();

    for (const declaration of declarations) {
        if (declaration.type === "ClassDeclaration") {
            classes.set(declaration.name, declaration);
        }
    }

    // Create a consistent signature for matching methods.
    function getMethodKey(method) {
        return (
            method.name +
            "(" +
            (method.parameters || [])
                .map(parameter => parameter.dataType)
                .join(",") +
            ")"
        );
    }

    // Infer the basic type of an expression.
    function getArgumentType(argument) {
        if (!argument) return "unknown";

        if (argument.type === "Literal") {
            switch (argument.literalType) {
                case "INTEGER_LITERAL":
                    return "int";

                case "FLOAT_LITERAL":
                    return "double";

                case "STRING_LITERAL":
                    return "string";

                case "CHAR_LITERAL":
                    return "char";

                default:
                    return "unknown";
            }
        }

        if (argument.type === "Identifier") {
            return "unknown";
        }

        return "unknown";
    }

    // Check whether argument types match method parameter types.
    function parametersMatch(method, argumentsList) {
        const parameters = method.parameters || [];

        if (parameters.length !== argumentsList.length) {
            return false;
        }

        return parameters.every((parameter, index) => {
            const argumentType = getArgumentType(argumentsList[index]);
            const parameterType = String(parameter.dataType || "")
                .replace(/\b(const|volatile)\b/g, "")
                .replace(/[*&]/g, "")
                .trim();

            if (argumentType === "unknown") {
                return true;
            }

            if (
                argumentType === "double" &&
                parameterType === "float"
            ) {
                return true;
            }

            return argumentType === parameterType;
        });
    }


    // Check whether a method is virtual in a class or its ancestors.
    function isVirtualMethod(className, methodKey, visited = new Set()) {
        if (visited.has(className)) return false;

        visited.add(className);

        const currentClass = classes.get(className);
        if (!currentClass) return false;

        for (const member of currentClass.members || []) {
            if (
                member.type === "FunctionDeclaration" &&
                getMethodKey(member) === methodKey &&
                (member.modifiers || []).includes("virtual")
            ) {
                return true;
            }
        }

        for (const parent of currentClass.superClasses || []) {
            if (isVirtualMethod(parent.name, methodKey, visited)) {
                return true;
            }
        }

        return false;
    }

    // Check whether dynamicClass inherits from staticClass.
    function isSubclass(dynamicClass, staticClass, visited = new Set()) {
        if (dynamicClass === staticClass) return true;
        if (visited.has(dynamicClass)) return false;

        visited.add(dynamicClass);

        const currentClass = classes.get(dynamicClass);
        if (!currentClass) return false;

        return (currentClass.superClasses || []).some(parent =>
            isSubclass(parent.name, staticClass, visited)
        );
    }

    // Find the most-derived implementation of a method.
    function findImplementation(className, methodKey, visited = new Set()) {
        if (visited.has(className)) return null;

        visited.add(className);

        const currentClass = classes.get(className);
        if (!currentClass) return null;

        for (const member of currentClass.members || []) {
           if (
    member.type === "FunctionDeclaration" &&
    getMethodKey(member) === methodKey &&
    member.body
) {
    return className + "::" + getMethodKey(member);
}
        }

        for (const parent of currentClass.superClasses || []) {
            const result = findImplementation(
                parent.name,
                methodKey,
                visited
            );

            if (result) return result;
        }

        return null;
    }

    // Extract a user-defined class name from a type.
    function getClassName(dataType) {
        const name = String(dataType || "")
            .replace(/\b(const|volatile)\b/g, "")
            .replace(/[*&]/g, "")
            .trim();

        return classes.has(name) ? name : null;
    }

    // Walk function bodies and track local object variables.
    function analyzeNode(node, variables) {
        if (!node) return;

        if (Array.isArray(node)) {
            for (const item of node) {
                analyzeNode(item, variables);
            }
            return;
        }

        if (typeof node !== "object") return;

        // Each block gets its own variable environment.
        if (node.type === "BlockStatement") {
            const blockVariables = new Map(variables);

            for (const statement of node.statements || []) {
                analyzeNode(statement, blockVariables);
            }

            return;
        }

        // Track declarations such as:
        // Animal* animal = new Dog();
        if (node.type === "VariableDeclaration") {
            for (const item of node.declarations || []) {
                if (item.initializer) {
                    analyzeNode(item.initializer, variables);
                }

                const staticClass = getClassName(node.dataType);

                if (
                    staticClass &&
                    item.initializer?.type === "NewExpression"
                ) {
                    variables.set(item.name, {
                        staticClass,
                        dynamicClass: item.initializer.className
                    });
                }
            }

            return;
        }

        // Analyze calls such as animal->sound().

        // Analyze calls such as animal->sound(10).
        if (
            node.type === "CallExpression" &&
            node.callee?.type === "MemberExpression" &&
            node.callee.object?.type === "Identifier"
        ) {
            const variableName = node.callee.object.name;
            const variableInfo = variables.get(variableName);

            if (variableInfo) {
                const { staticClass, dynamicClass } = variableInfo;
                const argumentCount = (node.arguments || []).length;

                if (isSubclass(dynamicClass, staticClass)) {
                    const staticClassInfo = classes.get(staticClass);// Find the matching overloaded method by name and argument types.
const candidateMethod = (
    staticClassInfo?.members || []
).find(member =>
    member.type === "FunctionDeclaration" &&
    member.name === node.callee.property &&
    parametersMatch(member, node.arguments || [])
);

                    if (candidateMethod) {
                        const virtualMethodKey =
                            getMethodKey(candidateMethod);

                        if (
                            isVirtualMethod(
                                staticClass,
                                virtualMethodKey
                            )
                        ) {
                            const resolvedMethod = findImplementation(
                                dynamicClass,
                                virtualMethodKey
                            );

                            if (resolvedMethod) {
                                node.dispatchType = "virtual";
                                node.staticClass = staticClass;
                                node.dynamicClass = dynamicClass;
                                node.resolvedMethod = resolvedMethod;
                            }
                        }
                    }
                }
            }
        }

        // Visit other child nodes.
        for (const [key, value] of Object.entries(node)) {
            if (
                key === "dispatchType" ||
                key === "staticClass" ||
                key === "dynamicClass" ||
                key === "resolvedMethod"
            ) {
                continue;
            }

            analyzeNode(value, variables);
        }
    }

    // Analyze global functions and class methods.
    for (const declaration of declarations) {
        if (declaration.type === "FunctionDeclaration") {
            analyzeNode(declaration.body, new Map());
        }

        if (declaration.type === "ClassDeclaration") {
            for (const member of declaration.members || []) {
                if (member.type === "FunctionDeclaration") {
                    analyzeNode(member.body, new Map());
                }
            }
        }
    }
}


function parseSyntax(tokens, language) {
    const parser = new Parser(tokens, language);
    return parser.parse();
}

module.exports = { parseSyntax };


