
"use strict";

// CompileX - Symbol Table Generator

function generateSymbolTable(ast) {
    const symbols = [];
    const errors = [];
    let nextScopeId = 0;

    // Track declarations separately for each scope.
    const declaredNames = new Map();

    function createScope(name, parentId = null) {
        return {
            id: nextScopeId++,
            name,
            parentId
        };
    }

    const globalScope = createScope("Global");

    function addSymbol(name, dataType, kind, scope, extra = {}) {
        if (!name) return;

        const symbol = {
            name,
            dataType: dataType || "unknown",
            kind,
            scope: scope.id,
            scopeName: scope.name,
            line: extra.line ?? null,
            column: extra.column ?? null,
            ...extra
        };

        // Detect duplicate variables, fields and parameters
        // within the same scope. Nested scopes may reuse names.
        const shouldCheckDuplicate = [
            "Variable",
            "Field",
            "Parameter"
        ].includes(kind);

        if (shouldCheckDuplicate) {
            if (!declaredNames.has(scope.id)) {
                declaredNames.set(scope.id, new Map());
            }

            const scopeDeclarations = declaredNames.get(scope.id);

            if (scopeDeclarations.has(name)) {
                const previous = scopeDeclarations.get(name);

                errors.push({
                    type: "DuplicateDeclaration",
                    name,
                    message: `Duplicate declaration of '${name}' in the same scope.`,
                    line: symbol.line,
                    column: symbol.column,
                    previousLine: previous.line,
                    previousColumn: previous.column,
                    scope: scope.id,
                    scopeName: scope.name
                });
                            return;
            } else {
                scopeDeclarations.set(name, {
                    line: symbol.line,
                    column: symbol.column,
                    kind
                });
            }
        }

        symbols.push(symbol);
    }

    function visitVariableDeclaration(node, scope, kind = "Variable") {
        for (const declaration of node.declarations || []) {
            addSymbol(
                declaration.name,
                node.dataType,
                kind,
                scope,
                {
                    line: declaration.line,
                    column: declaration.column,
                    arraySize: declaration.arraySize ?? null
                }
            );
        }
    }

    function visitFunction(node, parentScope, className = null) {
        const functionName = className
            ? `${className}::${node.name}`
            : node.name;

        // Function names are not checked as duplicate variables.
        // This allows overloaded functions.
        addSymbol(
            functionName,
            node.returnType,
            "Function",
            parentScope,
            {
                parameterCount: (node.parameters || []).length,
                line: node.line ?? null,
                column: node.column ?? null
            }
        );

        const functionScope = createScope(
            `Function: ${functionName}`,
            parentScope.id
        );

        for (const parameter of node.parameters || []) {
            addSymbol(
                parameter.name,
                parameter.dataType,
                "Parameter",
                functionScope,
                {
                    line: parameter.line ?? null,
                    column: parameter.column ?? null
                }
            );
        }

        if (node.body) {
            visitBlock(node.body, functionScope, false);
        }
    }

    function visitClass(node, parentScope) {
        addSymbol(
            node.name,
            "class",
            "Class",
            parentScope
        );

        const classScope = createScope(
            `Class: ${node.name}`,
            parentScope.id
        );

        for (const member of node.members || []) {
            if (member.type === "VariableDeclaration") {
                visitVariableDeclaration(
                    member,
                    classScope,
                    "Field"
                );
            } else if (member.type === "FunctionDeclaration") {
                visitFunction(member, classScope, node.name);
            } else if (member.type === "ConstructorDeclaration") {
                const constructorName = `${node.name}::${member.name}`;

                addSymbol(
                    constructorName,
                    "constructor",
                    "Constructor",
                    classScope,
                    {
                        parameterCount: (member.parameters || []).length,
                        line: member.line ?? null,
                        column: member.column ?? null
                    }
                );

                const constructorScope = createScope(
                    `Constructor: ${node.name}`,
                    classScope.id
                );

                for (const parameter of member.parameters || []) {
                    addSymbol(
                        parameter.name,
                        parameter.dataType,
                        "Parameter",
                        constructorScope,
                        {
                            line: parameter.line ?? null,
                            column: parameter.column ?? null
                        }
                    );
                }

                if (member.body) {
                    visitBlock(member.body, constructorScope, false);
                }
            }
        }
    }

    function visitBlock(node, parentScope, createNewScope = true) {
        if (!node || node.type !== "BlockStatement") return;

        const currentScope = createNewScope
            ? createScope("Block", parentScope.id)
            : parentScope;

        for (const statement of node.statements || []) {
            visitNode(statement, currentScope);
        }
    }

    function visitNode(node, scope) {
        if (!node || typeof node !== "object") return;

        switch (node.type) {
            case "VariableDeclaration":
                visitVariableDeclaration(node, scope);
                break;

            case "FunctionDeclaration":
                visitFunction(node, scope);
                break;

            case "ClassDeclaration":
            case "StructDeclaration":
                visitClass(node, scope);
                break;

            case "BlockStatement":
                visitBlock(node, scope);
                break;

            case "ForStatement": {
                const forScope = createScope("For Loop", scope.id);

                if (node.init) {
                    visitNode(node.init, forScope);
                }

                if (node.initializer) {
                    visitNode(node.initializer, forScope);
                }

                if (node.body) {
                    visitNode(node.body, forScope);
                }

                if (node.consequent) {
                    visitNode(node.consequent, forScope);
                }

                break;
            }

            default:
                // Visit nested AST nodes without revisiting metadata.
                for (const [key, value] of Object.entries(node)) {
                    if (
                        key === "type" ||
                        key === "line" ||
                        key === "column" ||
                        key === "name" ||
                        key === "value" ||
                        key === "dataType" ||
                        key === "returnType" ||
                        key === "operator" ||
                        key === "modifiers" ||
                        key === "dispatchType" ||
                        key === "staticClass" ||
                        key === "dynamicClass" ||
                        key === "resolvedMethod"
                    ) {
                        continue;
                    }

                    if (Array.isArray(value)) {
                        for (const item of value) {
                            if (item && typeof item === "object") {
                                visitNode(item, scope);
                            }
                        }
                    } else if (value && typeof value === "object") {
                        visitNode(value, scope);
                    }
                }
        }
    }

    const declarations = ast?.declarations || [];

    for (const declaration of declarations) {
        visitNode(declaration, globalScope);
    }

    return {
        success: errors.length === 0,
        symbols,
        totalSymbols: symbols.length,
        scopes: nextScopeId,
        errors,
        totalErrors: errors.length
    };
}

module.exports = { generateSymbolTable };




