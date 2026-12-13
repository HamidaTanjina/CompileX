
"use strict";

// CompileX - Semantic Analyzer
// Educational semantic checks for supported C, C++ and Java subsets.

function analyzeSemantics(ast, symbolTable, language) {
    const errors = [];
   const globalScope = createScope();
    const functionTable = new Map();
    const classTable = new Map();
const accessContext = {
    currentClass: null
};
    const builtins = new Set([
        "printf", "scanf", "fprintf", "fscanf",
        "sprintf", "snprintf", "puts", "gets",
        "getchar", "putchar", "malloc", "free",
        "sizeof", "main",
        "cout", "cin", "cerr", "clog",
        "endl", "string",
        "System", "Math", "Integer", "Double",
        "String", "Scanner", "out", "in"
    ]);

    const numericTypes = new Set([
        "char", "short", "int", "long",
        "float", "double", "byte"
    ]);

    function normalizeType(type) {
        return String(type || "unknown")
            .replace(/\s+/g, " ")
            .trim();
    }

    function baseType(type) {
        return normalizeType(type)
            .replace(/[*&]+/g, "")
            .replace(/\[\]/g, "")
            .trim();
    }

    function isNumeric(type) {
        return numericTypes.has(baseType(type));
    }

    function isCompatible(target, source) {
        target = normalizeType(target);
        source = normalizeType(source);

        if (
            target === "unknown" ||
            source === "unknown" ||
            target === source
        ) {
            return true;
        }

        if (isNumeric(target) && isNumeric(source)) {
            return true;
        }

        if (
            (target === "String" || target === "string") &&
            (source === "String" || source === "string")
        ) {
            return true;
        }

        if (
            target.endsWith("*") &&
            (source === "null" || source === "nullptr")
        ) {
            return true;
        }

        return false;
    }

    function report(type, message, node = {}) {
        errors.push({
            type,
            message,
            line: node.line ?? null,
            column: node.column ?? null
        });
    }

    function createScope(parent = null) {
        return {
            symbols: new Map(),
            parent
        };
    }

    function declare(scope, name, dataType, kind = "Variable", extra = {}) {
        if (!name) return;

        if (scope.symbols.has(name)) {
            return;
        }

        scope.symbols.set(name, {
            dataType: normalizeType(dataType),
            kind,
            ...extra
        });
    }

    function lookup(scope, name) {
        let current = scope;

        while (current) {
            if (current.symbols.has(name)) {
                return current.symbols.get(name);
            }

            current = current.parent;
        }

        return null;
    }

    function getFunctions(name) {
        return functionTable.get(name) || [];
    }
function hasClassMember(className, memberName, visited = new Set()) {
    if (!className || visited.has(className)) {
        return false;
    }

    visited.add(className);

    const classNode = classTable.get(className);

    if (!classNode) {
        return false;
    }

    // Check members declared directly in this class.
    const memberExists = (classNode.members || []).some(member => {
        if (member.type === "VariableDeclaration") {
            return (member.declarations || []).some(
                item => item.name === memberName
            );
        }

        if (
            member.type === "FunctionDeclaration" ||
            member.type === "ConstructorDeclaration"
        ) {
            return member.name === memberName;
        }

        return false;
    });

    if (memberExists) {
        return true;
    }

    // Check the parent class.
    const parents = [
        ...(classNode.superClasses || []),
        ...(classNode.superClass ? [classNode.superClass] : [])
    ];

    return parents.some(parent => {
        const parentName = typeof parent === "string"
            ? parent
            : parent.name;

        return hasClassMember(parentName, memberName, visited);
    });
}
function findClassMember(className, memberName, visited = new Set()) {
    if (!className || visited.has(className)) {
        return null;
    }

    visited.add(className);

    const classNode = classTable.get(className);

    if (!classNode) {
        return null;
    }

    // Search direct class members.
    for (const member of classNode.members || []) {
        if (member.type === "VariableDeclaration") {
            const item = (member.declarations || []).find(
                declaration => declaration.name === memberName
            );

            if (item) {
                return {
                    member,
                    declaration: item,
                    access: member.access || (
                        classNode.type === "StructDeclaration"
                            ? "public"
                            : language === "java"
                                ? "package-private"
                                : "private"
                    ),
                    declaringClass: className
                };
            }
        }

        if (
            member.type === "FunctionDeclaration" ||
            member.type === "ConstructorDeclaration"
        ) {
            if (member.name === memberName) {
                return {
                    member,
                    declaration: null,
                    access: member.access || (
                        classNode.type === "StructDeclaration"
                            ? "public"
                            : language === "java"
                                ? "package-private"
                                : "private"
                    ),
                    declaringClass: className
                };
            }
        }
    }

    // Search inherited members.
    const parents = [
        ...(classNode.superClasses || []),
        ...(classNode.superClass ? [classNode.superClass] : [])
    ];

    for (const parent of parents) {
        const parentName = typeof parent === "string"
            ? parent
            : parent.name;

        const found = findClassMember(
            parentName,
            memberName,
            visited
        );

        if (found) {
            return found;
        }
    }

    return null;
}

function isDerivedFrom(className, parentName, visited = new Set()) {
    if (!className || visited.has(className)) {
        return false;
    }

    if (className === parentName) {
        return true;
    }

    visited.add(className);

    const classNode = classTable.get(className);

    if (!classNode) {
        return false;
    }
    const parents = [
        ...(classNode.superClasses || []),
        ...(classNode.superClass ? [classNode.superClass] : [])
    ];

    return parents.some(parent => {
        const name = typeof parent === "string"
            ? parent
            : parent.name;

        return isDerivedFrom(name, parentName, visited);
    });
}
function getEffectiveMemberAccess(
    className,
    declaringClass,
    memberAccess,
    visited = new Set()
) {
    if (className === declaringClass) {
        return memberAccess;
    }

    if (!className || visited.has(className)) {
        return null;
    }

    visited.add(className);

    const classNode = classTable.get(className);

    if (!classNode) {
        return null;
    }

    for (const parent of classNode.superClasses || []) {
        const parentName = typeof parent === "string"
            ? parent
            : parent.name;

        const inheritedAccess = getEffectiveMemberAccess(
            parentName,
            declaringClass,
            memberAccess,
            new Set(visited)
        );

        if (inheritedAccess) {
            const inheritanceMode = parent.access ||
                (language === "cpp" ? "private" : "public");

            if (inheritanceMode === "private") {
                return inheritedAccess === "private"
                    ? "private"
                    : "private";
            }

            if (
                inheritanceMode === "protected" &&
                inheritedAccess !== "private"
            ) {
                return "protected";
            }

            return inheritedAccess;
        }
    }

    return null;
}
 function addFunction(node, className = null) {
    const functionInfo = {
        node,
        parameters: node.parameters || [],
        returnType: node.returnType || "void"
    };

    const qualifiedName = className
        ? `${className}::${node.name}`
        : node.name;

    if (!functionTable.has(qualifiedName)) {
        functionTable.set(qualifiedName, []);
    }

    functionTable.get(qualifiedName).push(functionInfo);

    // Java methods can be called directly from other methods
    // inside the same class, so also register their simple names.
    if (className && language === "java") {
        if (!functionTable.has(node.name)) {
            functionTable.set(node.name, []);
        }

        functionTable.get(node.name).push(functionInfo);
    }
}
function validateConstructorCall(
    className,
    argumentsList,
    scope,
    node,
    currentFunction = null
) {
    const classNode = classTable.get(className);

    if (!classNode) {
        return;
    }

    const constructors = classNode.constructors || [];
    const argumentTypes = (argumentsList || []).map(argument =>
        inferType(argument, scope, currentFunction)
    );

    // A class without an explicit constructor has an implicit
    // default constructor that accepts zero arguments.
    if (constructors.length === 0) {
        if (argumentTypes.length > 0) {
            report(
                "ConstructorArgumentMismatch",
                `Class '${className}' has no declared constructor that accepts ${argumentTypes.length} argument(s).`,
                node
            );
        }

        return;
    }

    const countMatches = constructors.filter(
        constructor =>
            (constructor.parameters || []).length === argumentTypes.length
    );

    if (countMatches.length === 0) {
        const expectedCounts = [
            ...new Set(
                constructors.map(
                    constructor => (constructor.parameters || []).length
                )
            )
        ].join(" or ");

        report(
            "ConstructorArgumentCountMismatch",
            `Constructor '${className}' expects ${expectedCounts} argument(s), but received ${argumentTypes.length}.`,
            node
        );

        return;
    }

    const matchingConstructor = countMatches.some(constructor =>
        (constructor.parameters || []).every((parameter, index) =>
            isCompatible(parameter.dataType, argumentTypes[index])
        )
    );

    if (!matchingConstructor) {
        report(
            "ConstructorTypeMismatch",
            `No constructor of class '${className}' accepts the supplied argument types (${argumentTypes.join(", ")}).`,
            node
        );
    }
}

    // Register top-level declarations before checking function bodies.
    // This permits functions to call functions declared later.
    const declarations = ast?.declarations || [];

    for (const node of declarations) {
        if (node.type === "FunctionDeclaration") {
            addFunction(node);
        }

        if (
            node.type === "ClassDeclaration" ||
            node.type === "StructDeclaration"
        ) {
            classTable.set(node.name, node);
            declare(globalScope, node.name, node.name, "Class");

            for (const member of node.members || []) {
                if (member.type === "FunctionDeclaration") {
                    addFunction(member, node.name);
                }

                if (member.type === "ConstructorDeclaration") {
                    if (!classTable.get(node.name).constructors) {
                        classTable.get(node.name).constructors = [];
                    }

                    classTable.get(node.name).constructors.push(member);
                }
            }
        }

        if (node.type === "VariableDeclaration") {
            for (const item of node.declarations || []) {
                declare(globalScope, item.name, node.dataType, "Variable", { arraySize: item.arraySize ?? null });
            }
        }
    }

    // Check duplicate declarations already detected by Phase 4.
    for (const error of symbolTable?.errors || []) {
        if (error.type === "DuplicateDeclaration") {
            report(
                "DuplicateDeclaration",
                error.message,
                {
                    line: error.line,
                    column: error.column
                }
            );
        }
    }

    function inferType(node, scope, currentFunction = null) {
        if (!node) return "void";

        switch (node.type) {
            case "Literal": {
                const types = {
                    INTEGER_LITERAL: "int",
                    FLOAT_LITERAL: "float",
                    STRING_LITERAL:
                        language === "java" ? "String" : "string",
                    CHAR_LITERAL: "char",
                    BOOLEAN_LITERAL: language === "cpp" ? "bool" : "boolean",
                    NULL_LITERAL: "null"
                };

                return types[node.literalType] || "unknown";
            }

   case "Identifier": {
    // Java and C++ this keyword
    if (node.name === "this") {
        return accessContext.currentClass || "unknown";
    }

    if (language === "cpp") {
        const cppBuiltinTypes = {
            cout: "ostream",
            cerr: "ostream",
            clog: "ostream",
            cin: "istream",
            endl: "stream_manipulator",
            flush: "stream_manipulator",
            string: "string"
        };

        if (cppBuiltinTypes[node.name]) {
            return cppBuiltinTypes[node.name];
        }
    }

    if (language === "cpp") {
        const cppBuiltinTypes = {
            cout: "ostream",
            cerr: "ostream",
            clog: "ostream",
            cin: "istream",
            endl: "stream_manipulator",
            flush: "stream_manipulator",
            string: "string"
        };

        if (cppBuiltinTypes[node.name]) {
            return cppBuiltinTypes[node.name];
        }
    }
    if (builtins.has(node.name)) {
        return "unknown";
    }

    const symbol = lookup(scope, node.name);

    if (symbol) {
        return symbol.dataType;
    }

    // Check inherited class members when an identifier
    // is used directly inside a class method.
    const currentClass = accessContext.currentClass;

    if (currentClass) {
        const found = findClassMember(
            currentClass,
            node.name
        );

        if (found) {
            const declaringClass = found.declaringClass;

            if (
                found.access === "private" &&
                currentClass !== declaringClass
            ) {
                report(
                    "PrivateMemberAccess",
                    `Private member '${node.name}' of class '${declaringClass}' cannot be accessed from class '${currentClass}'.`,
                    node
                );
            }

            if (
                found.access === "protected" &&
                currentClass !== declaringClass &&
                !isDerivedFrom(currentClass, declaringClass)
            ) {
                report(
                    "ProtectedMemberAccess",
                    `Protected member '${node.name}' of class '${declaringClass}' cannot be accessed from class '${currentClass}'.`,
                    node
                );
            }

            if (found.member.type === "VariableDeclaration") {
                return found.member.dataType;
            }

            if (found.member.type === "FunctionDeclaration") {
                return found.member.returnType || "void";
            }
        }
    }

    report(
        "UndeclaredIdentifier",
        `Identifier '${node.name}' is not declared.`,
        node
    );

    return "unknown";
}

            case "BinaryExpression": {
                const left = inferType(
                    node.left, scope, currentFunction
                );

                const right = inferType(
                    node.right, scope, currentFunction
                );

                if (
                    ["==", "!=", "<", ">", "<=", ">=",
                     "&&", "||"].includes(node.operator)
                ) {
                    return language === "cpp" ? "bool" : "boolean";
                }

                if (node.operator === "<<"
                    || node.operator === ">>") {
                    return left;
                }

                const leftBase = baseType(left);
                const rightBase = baseType(right);

                const isStringType = type =>
                    ["string", "String"].includes(baseType(type));

                if (
                    node.operator === "+" &&
                    language === "java" &&
                    (isStringType(left) || isStringType(right))
                ) {
                    return "String";
                }

                if (
                    node.operator === "+" &&
                    language === "cpp" &&
                    isStringType(left) &&
                    isStringType(right)
                ) {
                    return "string";
                }

                const arithmeticOperators = [
                    "+", "-", "*", "/", "%",
                    "&", "|", "^"
                ];

                if (arithmeticOperators.includes(node.operator)) {
                    if (left === "unknown" || right === "unknown") {
                        return "unknown";
                    }

                    if (isNumeric(left) && isNumeric(right)) {
                        return (
                            leftBase === "double" ||
                            rightBase === "double" ||
                            leftBase === "float" ||
                            rightBase === "float"
                        ) ? "float" : "int";
                    }

                    report(
                        "TypeMismatch",
                        `Operator '${node.operator}' cannot be applied to types '${left}' and '${right}'.`,
                        node
                    );

                    return "unknown";
                }

                if (isNumeric(left) && isNumeric(right)) {
                    return (
                        leftBase === "double" ||
                        rightBase === "double" ||
                        leftBase === "float" ||
                        rightBase === "float"
                    ) ? "float" : "int";
                }

                return left;
            }
            case "AssignmentExpression": {
                const targetType = inferType(
                    node.left, scope, currentFunction
                );

                const sourceType = inferType(
                    node.right, scope, currentFunction
                );

                if (
                    (node.left.type === "Identifier" || node.left.type === "IndexExpression") &&
                    !isCompatible(targetType, sourceType)
                ) {
                    report(
                        "TypeMismatch",
                        `Cannot assign '${sourceType}' to '${targetType}'.`,
                        node.left
                    );
                }

                return targetType;
            }

            case "UnaryExpression": {
                const argumentType = inferType(
                    node.argument, scope, currentFunction
                );

                if (node.operator === "*") {
                    const pointerType = normalizeType(argumentType);

                    if (
                        !["c", "cpp"].includes(language) ||
                        !/\*\s*$/.test(pointerType)
                    ) {
                        if (argumentType !== "unknown") {
                            report(
                                "InvalidPointerDereference",
                                `Cannot dereference non-pointer type '${argumentType}'.` ,
                                node
                            );
                        }

                        return "unknown";
                    }

                    return pointerType.replace(/\s*\*$/, "").trim() || "unknown";
                }

                const addressableTypes = [
                    "Identifier",
                    "MemberExpression",
                    "IndexExpression"
                ];

                const isAddressable =
                    addressableTypes.includes(node.argument?.type) ||
                    (
                        node.argument?.type === "UnaryExpression" &&
                        node.argument.operator === "*"
                    );

                if (node.operator === "&" && !isAddressable) {
                    report(
                        "InvalidAddressOfOperand",
                        "Address-of operator requires an addressable expression.",
                        node
                    );
                    return "unknown";
                }

                if (
                    node.operator === "&" &&
                    ["c", "cpp"].includes(language) &&
                    argumentType !== "unknown"
                ) {
                    return `${argumentType} *`;
                }

                return argumentType;
            }

            case "UpdateExpression":
                return inferType(
                    node.argument, scope, currentFunction
                );

            case "ConditionalExpression": {
                inferType(node.test, scope, currentFunction);

                const first = inferType(
                    node.consequent, scope, currentFunction
                );

                const second = inferType(
                    node.alternate, scope, currentFunction
                );

                return isCompatible(first, second)
                    ? first
                    : "unknown";
            }

case "MemberExpression": {
    const objectType = inferType(
        node.object,
        scope,
        currentFunction
    );

    if (
        node.operator === "." &&
        objectType !== "unknown" &&
        /\*\s*$/.test(normalizeType(objectType))
    ) {
        report(
            "InvalidObjectMemberAccess",
            `Operator '.' requires a non-pointer object, but got '${objectType}'.`,
            {
                line: node.propertyLine ?? node.line,
                column: node.propertyColumn ?? node.column
            }
        );

        return "unknown";
    }

    if (
        node.operator === "->" &&
        objectType !== "unknown" &&
        !/\*\s*$/.test(normalizeType(objectType))
    ) {
        report(
            "InvalidPointerMemberAccess",
            `Operator '->' requires a pointer, but got '${objectType}'.`,
            {
                line: node.propertyLine ?? node.line,
                column: node.propertyColumn ?? node.column
            }
        );

        return "unknown";
    }

    const className = baseType(objectType)
        .replace(/^struct\s+/, "")
        .trim();

    if (
        node.operator === "->" &&
        objectType !== "unknown" &&
        !classTable.has(className)
    ) {
        report(
            "InvalidPointerMemberAccess",
            `Operator '->' requires a pointer to a class or struct, but got '${objectType}'.`,
            {
                line: node.propertyLine ?? node.line,
                column: node.propertyColumn ?? node.column
            }
        );

        return "unknown";
    }

    let memberResultType = "unknown";

    if (classTable.has(className)) {
        const found = findClassMember(
            className,
            node.property
        );

        if (!found) {
            report(
                "UndeclaredMember",
                `Member '${node.property}' is not declared in class '${className}' or its parent classes.`,
                {
                    line: node.propertyLine ?? node.line,
                    column: node.propertyColumn ?? node.column
                }
            );
        } else {
            memberResultType =
                found.member.type === "VariableDeclaration"
                    ? found.member.dataType
                    : found.member.type === "FunctionDeclaration"
                        ? found.member.returnType || "void"
                        : "unknown";

            const currentClass = accessContext.currentClass;

            const effectiveAccess = getEffectiveMemberAccess(
                className,
                found.declaringClass,
                found.access
            );

            const location = {
                line: node.propertyLine ?? node.line,
                column: node.propertyColumn ?? node.column
            };

            if (
                effectiveAccess === "private" &&
                currentClass !== className
            ) {
                report(
                    "PrivateMemberAccess",
                    `Private member '${node.property}' of class '${found.declaringClass}' cannot be accessed through class '${className}' from class '${currentClass || "outside"}'.`,
                    location
                );
            } else if (
                effectiveAccess === "protected" &&
                currentClass !== className &&
                !isDerivedFrom(currentClass, className)
            ) {
                report(
                    "ProtectedMemberAccess",
                    `Protected member '${node.property}' cannot be accessed through class '${className}' from class '${currentClass || "outside"}'.`,
                    location
                );
            }
        }
    }

    return memberResultType;
}
         case "IndexExpression": {
                const indexType = inferType(node.index, scope, currentFunction);

                if (
                    indexType !== "unknown" &&
                    !["int", "byte", "short", "char"].includes(indexType)
                ) {
                    report(
                        "InvalidArrayIndex",
                        `Array index must be an integer, but got '${indexType}'.`,
                        node.index
                    );
                }

                const arraySymbol =
                    node.object?.type === "Identifier"
                        ? lookup(scope, node.object.name)
                        : null;

                const indexValue =
                    node.index?.type === "Literal" &&
                    node.index.literalType === "INTEGER_LITERAL"
                        ? Number(node.index.value)
                        : null;

                const sizeNode = arraySymbol?.arraySize;

                const arrayLength =
                    sizeNode?.type === "Literal" &&
                    sizeNode.literalType === "INTEGER_LITERAL"
                        ? Number(sizeNode.value)
                        : null;

                if (
                    Number.isInteger(indexValue) &&
                    Number.isInteger(arrayLength) &&
                    arrayLength > 0 &&
                    (indexValue < 0 || indexValue >= arrayLength)
                ) {
                    report(
                        "InvalidArrayIndex",
                        `Array index ${indexValue} is outside the bounds of '${node.object.name}' (valid indexes: 0 to ${arrayLength - 1}).`,
                        node.index
                    );
                }

                return baseType(
                    inferType(node.object, scope, currentFunction)
                );
            }

case "NewExpression": {
    const className = node.className;
    const argumentsList = node.arguments || [];

    // Array allocation does not require a declared class.
    if (node.isArray) {
        for (const argument of argumentsList) {
            inferType(argument, scope, currentFunction);
        }

        return className;
    }

    // Java standard library: Scanner is a built-in class.
    if (language === "java" && className === "Scanner") {
        for (const argument of argumentsList) {
            inferType(argument, scope, currentFunction);
        }

        return "Scanner";
    }

    const classNode = classTable.get(className);

    if (!classNode) {
        report(
            "UnknownClass",
            `Class '${className}' is not declared.`,
            node
        );

        for (const argument of argumentsList) {
            inferType(argument, scope, currentFunction);
        }
    } else {
        validateConstructorCall(
            className,
            argumentsList,
            scope,
            node,
            currentFunction
        );
    }

    return className;
}
case "CallExpression": {
    const argumentsList = node.arguments || [];

    const argumentTypes = argumentsList.map(argument =>
        inferType(argument, scope, currentFunction)
    );

    // Ordinary function calls: add(10, 20)
    if (node.callee.type === "Identifier") {
        const name = node.callee.name;

        if (builtins.has(name)) {
            return "unknown";
        }

        const functions = getFunctions(name);

        if (functions.length === 0) {
            const variable = lookup(scope, name);

            report(
                "UndeclaredFunction",
                variable
                    ? `'${name}' is not a function.`
                    : `Function '${name}' is not declared.`,
                node.callee
            );

            return "unknown";
        }

        const countMatches = functions.filter(
            fn => fn.parameters.length === argumentsList.length
        );

        if (countMatches.length === 0) {
            report(
                "ArgumentCountMismatch",
                `Function '${name}' expects ${
                    [...new Set(functions.map(fn => fn.parameters.length))].join(" or ")
                } argument(s), but received ${
                    argumentsList.length
                }.`,
                node.callee
            );

            return functions[0].returnType;
        }

        let matching = null;
        let bestScore = Infinity;
        let bestMatches = [];

        countMatches.forEach(function (fn) {
            let score = 0;
            let compatible = true;

            fn.parameters.forEach(function (parameter, index) {
                const expected = normalizeType(parameter.dataType);
                const actual = normalizeType(argumentTypes[index]);

                if (expected === actual) {
                    return;
                }

                if (actual === "unknown") {
                    score += 2;
                } else if (isCompatible(expected, actual)) {
                    score += 1;
                } else {
                    compatible = false;
                }
            });

            if (compatible && score < bestScore) {
                matching = fn;
                bestScore = score;
                bestMatches = [fn];
            } else if (compatible && score === bestScore) {
                bestMatches.push(fn);
            }
        });

        if (!matching) {
            const expectedTypes = countMatches.map(fn =>
                `(${fn.parameters.map(parameter => parameter.dataType).join(", ")})`
            ).join(" or ");

            report(
                "ArgumentTypeMismatch",
                `No overload of function '${name}' accepts argument types (${argumentTypes.join(", ")}). Expected: ${expectedTypes}.`,
                node
            );

            return countMatches[0].returnType;
        }

        if (language === "cpp" && bestMatches.length > 1) {
            const ambiguousTypes = bestMatches.map(fn =>
                `(${fn.parameters.map(parameter => parameter.dataType).join(", ")})`
            ).join(" and ");

            report(
                "AmbiguousOverload",
                `Call to '${name}' is ambiguous. Equally compatible overloads: ${ambiguousTypes}.`,
                node
            );

            return bestMatches[0].returnType;
        }

        if (language === "cpp" && functions.length > 1) {
            const parameterTypes = matching.parameters.map(parameter =>
                normalizeType(parameter.dataType)
                    .replace(/[^A-Za-z0-9_]+/g, "_")
                    .replace(/^_+|_+$/g, "") || "unknown"
            );

            node.resolvedFunctionName =
                name + "__" + parameterTypes.join("__");
        }

        return matching.returnType;
    }

    // Object method calls: calc.add(10)
    if (node.callee.type === "MemberExpression") {
        const objectType = inferType(
            node.callee.object,
            scope,
            currentFunction
        );

        if (
        node.callee.operator === "." &&
        objectType !== "unknown" &&
        /\*\s*$/.test(normalizeType(objectType))
    ) {
        report(
            "InvalidObjectMemberAccess",
            `Operator '.' requires a non-pointer object, but got '${objectType}'.`,
            {
                line: node.callee.propertyLine ?? node.line,
                column: node.callee.propertyColumn ?? node.column
            }
        );

        return "unknown";
    }

    if (
        node.callee.operator === "->" &&
        objectType !== "unknown" &&
        !/\*\s*$/.test(normalizeType(objectType))
    ) {
        report(
            "InvalidPointerMemberAccess",
            `Operator '->' requires a pointer, but got '${objectType}'.`,
            {
                line: node.callee.propertyLine ?? node.line,
                column: node.callee.propertyColumn ?? node.column
            }
        );

        return "unknown";
    }

    const className = baseType(objectType)
        .replace(/^struct\s+/, "")
        .trim();

    if (
        node.callee.operator === "->" &&
        objectType !== "unknown" &&
        !classTable.has(className)
    ) {
        report(
            "InvalidPointerMemberAccess",
            `Operator '->' requires a pointer to a class or struct, but got '${objectType}'.`,
            {
                line: node.callee.propertyLine ?? node.line,
                column: node.callee.propertyColumn ?? node.column
            }
        );

        return "unknown";
    }

        // Preserve existing member and access validation.
        inferType(
            node.callee,
            scope,
            currentFunction
        );

        const found = findClassMember(
            className,
            node.callee.property
        );

        if (!found) {
            return "unknown";
        }

        if (found.member.type !== "FunctionDeclaration") {
            report(
                "NotCallable",
                `Member '${node.callee.property}' is not a function.`,
                node.callee
            );

            return "unknown";
        }

        const method = found.member;
        const expected = (method.parameters || []).length;
        const received = argumentsList.length;

        if (expected !== received) {
            report(
                "ArgumentCountMismatch",
                `Method '${node.callee.property}' expects ${expected} argument(s), but received ${received}.`,
                node.callee
            );
        }

        return method.returnType || "void";
    }

    inferType(node.callee, scope, currentFunction);
    return "unknown";
}

            default:
                return "unknown";
        }
    }

    function visitVariableDeclaration(node, scope) {
        for (const item of node.declarations || []) {
            declare(scope, item.name, node.dataType, "Variable", { arraySize: item.arraySize ?? null });

            if (item.initializer) {
                let sourceType;

if (item.initializer.type === "ConstructorCall") {
    validateConstructorCall(
        node.dataType,
        item.initializer.arguments || [],
        scope,
        item
    );

    sourceType = node.dataType;
}else {
                    sourceType = inferType(item.initializer, scope);
                }

                if (!isCompatible(node.dataType, sourceType)) {
                    report(
                        "TypeMismatch",
                        `Cannot initialize '${node.dataType}' variable '${item.name}' with '${sourceType}'.`,
                        item
                    );
                }
            }
        }
    }
function statementListAlwaysReturns(statements) {
    for (const statement of statements || []) {
        if (statementAlwaysReturns(statement)) return true;

        if (
            statement &&
            ["BreakStatement", "ContinueStatement"].includes(statement.type)
        ) {
            return false;
        }
    }
    return false;
}

function statementAlwaysReturns(node) {
    if (!node) return false;

    if (node.type === "ReturnStatement") return true;

    if (node.type === "BlockStatement") {
        return statementListAlwaysReturns(node.statements);
    }

    if (node.type === "IfStatement") {
        return Boolean(
            node.elseBranch &&
            statementAlwaysReturns(node.thenBranch) &&
            statementAlwaysReturns(node.elseBranch)
        );
    }

    if (node.type === "SwitchStatement") {
        const cases = node.cases || [];
        return Boolean(
            cases.length > 0 &&
            cases.some(item => item.test === null) &&
            cases.every(item =>
                statementListAlwaysReturns(item.consequent)
            )
        );
    }

    return false;
}

function visitFunction(node, parentScope, className = null) {
    const scope = createScope(parentScope);
    const previousClass = accessContext.currentClass;

    if (className) {
        accessContext.currentClass = className;
    }

    for (const parameter of node.parameters || []) {
        if (parameter.name) {
            declare(
                scope,
                parameter.name,
                parameter.dataType,
                "Parameter"
            );
        }
    }

    if (node.body) {
        visitBlock(node.body, scope, false, node);

        const returnType = normalizeType(node.returnType ?? node.dataType);
        const currentLanguage = String(language || "").toLowerCase();
        const isMainFunction =
            node.name === "main" && ["c", "cpp", "c++"].includes(currentLanguage);

        if (
            returnType !== "unknown" &&
            returnType !== "void" &&
            !isMainFunction &&
            !statementAlwaysReturns(node.body)
        ) {
            report(
                "MissingReturnPath",
                `Function '${node.name}' may finish without returning a value.`,
                node
            );
        }
    }

    accessContext.currentClass = previousClass;
}

    function visitBlock(node, parentScope, createNew = true, currentFunction = null) {
        if (!node || node.type !== "BlockStatement") return;

        const scope = createNew
            ? createScope(parentScope)
            : parentScope;

        for (const statement of node.statements || []) {
            visitNode(statement, scope, currentFunction);
        }
    }

    function visitNode(node, scope, currentFunction = null) {
        if (!node || typeof node !== "object") return;

        switch (node.type) {
            case "VariableDeclaration":
                visitVariableDeclaration(node, scope);
                break;

            case "BlockStatement":
                visitBlock(node, scope, true, currentFunction);
                break;

            case "FunctionDeclaration":
                visitFunction(node, scope);
                break;

            case "ConstructorDeclaration":
                visitFunction({
                    ...node,
                    returnType: "void"
                }, scope);
                break;

            case "ExpressionStatement":
                inferType(node.expression, scope, currentFunction);
                break;

            case "IfStatement":
                inferType(node.condition, scope, currentFunction);
                visitNode(node.thenBranch, scope, currentFunction);

                if (node.elseBranch) {
                    visitNode(node.elseBranch, scope, currentFunction);
                }
                break;

            case "WhileStatement":
            case "DoWhileStatement":
                inferType(node.condition, scope, currentFunction);
                visitNode(node.body, scope, currentFunction);
                break;

            case "ForStatement": {
                const forScope = createScope(scope);

                if (node.initializer) {
                    if (node.initializer.type === "VariableDeclaration") {
                        visitVariableDeclaration(
                            node.initializer,
                            forScope
                        );
                    } else {
                        inferType(node.initializer, forScope, currentFunction);
                    }
                }

                if (node.condition) {
                    inferType(node.condition, forScope, currentFunction);
                }

                if (node.update) {
                    inferType(node.update, forScope, currentFunction);
                }

                visitNode(node.body, forScope, currentFunction);
                break;
            }

            case "ReturnStatement": {
                const expected = currentFunction?.returnType || "void";

                if (!node.argument && expected !== "void") {
                    report(
                        "MissingReturnValue",
                        `Function returning '${expected}' must return a value.`,
                        node
                    );
                } else if (node.argument) {
                    const actual = inferType(
                        node.argument,
                        scope,
                        currentFunction
                    );

                    if (
                        expected !== "void" &&
                        !isCompatible(expected, actual)
                    ) {
                        report(
                            "ReturnTypeMismatch",
                            `Function expects return type '${expected}', but received '${actual}'.`,
                            node
                        );
                    }

                    if (expected === "void") {
                        report(
                            "UnexpectedReturnValue",
                            "A void function should not return a value.",
                            node
                        );
                    }
                }

                break;
            }

            case "SwitchStatement":
                inferType(node.discriminant, scope, currentFunction);

                for (const item of node.cases || []) {
                    if (item.test) {
                        inferType(item.test, scope, currentFunction);
                    }

                    for (const statement of item.consequent || []) {
                        visitNode(statement, scope, currentFunction);
                    }
                }
                break;

            case "ClassDeclaration":
            case "StructDeclaration": {
                const classScope = createScope(scope);

                for (const member of node.members || []) {
                    if (member.type === "VariableDeclaration") {
                        visitVariableDeclaration(member, classScope);
                    } else if (
                        member.type === "FunctionDeclaration" ||
                        member.type === "ConstructorDeclaration"
                    ) {
                        visitFunction(member, classScope, node.name);
                    }
                }

                break;
            }

            default:
                // Handle other statement and expression nodes.
                for (const [key, value] of Object.entries(node)) {
                    if (
                        ["type", "name", "value", "dataType",
                         "returnType", "operator", "modifiers",
                         "line", "column"].includes(key)
                    ) {
                        continue;
                    }

                    if (Array.isArray(value)) {
                        for (const child of value) {
                            if (child && typeof child === "object") {
                                visitNode(child, scope, currentFunction);
                            }
                        }
                    } else if (value && typeof value === "object") {
                        visitNode(value, scope, currentFunction);
                    }
                }
        }
    }

    // Analyze global declarations and function bodies.
    for (const node of declarations) {
        if (node.type === "FunctionDeclaration") {
            visitFunction(node, globalScope);
        } else if (
            node.type === "ClassDeclaration" ||
            node.type === "StructDeclaration"
        ) {
            visitNode(node, globalScope);
        } else if (node.type === "VariableDeclaration") {
            // Global variables were registered in the first pass.
            for (const item of node.declarations || []) {
                if (item.initializer) {
                    const sourceType = inferType(
                        item.initializer,
                        globalScope
                    );

                    if (!isCompatible(node.dataType, sourceType)) {
                        report(
                            "TypeMismatch",
                            `Cannot initialize '${node.dataType}' variable '${item.name}' with '${sourceType}'.`,
                            item
                        );
                    }
                }
            }
        }
    }

    return {
        success: errors.length === 0,
        errors,
        totalErrors: errors.length
    };
}

module.exports = { analyzeSemantics };


