function generateIntermediateCode(ast, language = "c") {
    let instructions = [];
    let tempCount = 0;
    let labelCount = 0;
    let loopStack = [];

    const topLevelFunctionCounts = new Map();

    (ast.declarations || []).forEach(function (item) {
        if (item.type === "FunctionDeclaration") {
            const count = topLevelFunctionCounts.get(item.name) || 0;
            topLevelFunctionCounts.set(item.name, count + 1);
        }
    });

    function getFunctionName(node) {
        const count = topLevelFunctionCounts.get(node.name) || 0;

        if (count <= 1) {
            return node.name;
        }

        const parameterTypes = (node.parameters || []).map(function (parameter) {
            return String(parameter.dataType || "unknown")
                .replace(/\s+/g, " ")
                .trim()
                .replace(/[^A-Za-z0-9_]+/g, "_")
                .replace(/^_+|_+$/g, "") || "unknown";
        });

        return node.name + "__" + parameterTypes.join("__");
    }

    function emit(text) {
        instructions.push(text);
    }

    function newTemp() {
        tempCount++;
        return "t" + tempCount;
    }

    function newLabel() {
        labelCount++;
        return "L" + labelCount;
    }

    function expression(node) {
        if (!node) return "";

        switch (node.type) {
            case "Literal":
                return String(node.value);

            case "Identifier":
                return node.name;

            case "BinaryExpression": {
                const left = expression(node.left);
                const right = expression(node.right);
                const temp = newTemp();

                emit(temp + " = " + left + " " + node.operator + " " + right);
                return temp;
            }

            case "AssignmentExpression": {
                const right = expression(node.right);
                const left = expression(node.left);

                if (node.operator === "=") {
                    emit(left + " = " + right);
                } else {
                    emit(left + " = " + left + " " +
                        node.operator.slice(0, -1) + " " + right);
                }

                return left;
            }

            case "UnaryExpression": {
                const value = expression(node.argument);

                if (node.operator === "++" || node.operator === "--") {
                    emit(value + " = " + value +
                        (node.operator === "++" ? " + 1" : " - 1"));
                    return value;
                }

                const temp = newTemp();
                emit(temp + " = " + node.operator + value);
                return temp;
            }

            case "UpdateExpression": {
                const value = expression(node.argument);

                if (node.operator === "++" || node.operator === "--") {
                    const oldValue = newTemp();
                    emit(oldValue + " = " + value);
                    emit(value + " = " + value +
                        (node.operator === "++" ? " + 1" : " - 1"));

                    return node.prefix ? value : oldValue;
                }

                return value;
            }

            case "CallExpression": {
                const args = (node.arguments || []).map(expression);

                args.forEach(function (arg) {
                    emit("param " + arg);
                });

                let functionName = "unknown";

                if (node.callee.type === "Identifier") {
                    functionName =
                        node.resolvedFunctionName || node.callee.name;
                } else if (node.callee.type === "MemberExpression") {
                    functionName =
                        expression(node.callee.object) + "." +
                        node.callee.property;
                } else {
                    functionName = expression(node.callee);
                }

                const temp = newTemp();

                emit(temp + " = call " + functionName +
                    ", " + args.length);

                return temp;
            }

            case "MemberExpression":
                return expression(node.object) + "." + node.property;

            case "IndexExpression":
                return expression(node.object) + "[" +
                    expression(node.index) + "]";

            case "ConditionalExpression": {
                const result = newTemp();
                const falseLabel = newLabel();
                const endLabel = newLabel();

                const test = expression(node.test);
                emit("ifFalse " + test + " goto " + falseLabel);

                const consequent = expression(node.consequent);
                emit(result + " = " + consequent);
                emit("goto " + endLabel);

                emit(falseLabel + ":");
                const alternate = expression(node.alternate);
                emit(result + " = " + alternate);

                emit(endLabel + ":");
                return result;
            }

            case "NewExpression": {
    const args = (node.arguments || []).map(expression);
    const temp = newTemp();

    if (node.isArray) {
        const elementType = node.className.replace(/\s*\[\]$/, "");
        const size = args.length > 0 ? args[0] : "0";

        emit(temp + " = newarray " + elementType + " " + size);

        return temp;
    }

    args.forEach(function (arg) {
        emit("param " + arg);
    });

    emit(temp + " = new " + node.className +
        "(" + args.length + ")");

    return temp;
}
            default:
                return "<?>";
        }
    }

    function statement(node) {
        if (!node) return;

        switch (node.type) {
            case "BlockStatement":
                (node.statements || []).forEach(statement);
                break;

            case "VariableDeclaration":
                (node.declarations || []).forEach(function (item) {
                    if (item.initializer) {
                        if (item.initializer.type === "ConstructorCall") {
                            const args = (item.initializer.arguments || [])
                                .map(expression);

                            args.forEach(function (arg) {
                                emit("param " + arg);
                            });

                            emit(
                                item.name + " = new " +
                                node.dataType + "(" + args.length + ")"
                            );
                        } else {
                            const value = expression(item.initializer);
                            emit(item.name + " = " + value);
                        }
                    } else {
                        emit(item.name + " = default");
                    }
                });
                break;

            case "ExpressionStatement":
                expression(node.expression);
                break;

            case "ReturnStatement":
                if (node.argument) {
                    emit("return " + expression(node.argument));
                } else {
                    emit("return");
                }
                break;

            case "IfStatement": {
                const falseLabel = newLabel();
                const endLabel = newLabel();

                const condition = expression(node.condition);

                emit("ifFalse " + condition + " goto " + falseLabel);
                statement(node.thenBranch);

                if (node.elseBranch) {
                    emit("goto " + endLabel);
                    emit(falseLabel + ":");
                    statement(node.elseBranch);
                    emit(endLabel + ":");
                } else {
                    emit(falseLabel + ":");
                }

                break;
            }

            case "WhileStatement": {
                const startLabel = newLabel();
                const endLabel = newLabel();

                emit(startLabel + ":");

                const condition = expression(node.condition);
                emit("ifFalse " + condition + " goto " + endLabel);

                loopStack.push({
                    breakLabel: endLabel,
                    continueLabel: startLabel
                });

                statement(node.body);
                loopStack.pop();

                emit("goto " + startLabel);
                emit(endLabel + ":");
                break;
            }

            case "DoWhileStatement": {
                const startLabel = newLabel();
                const endLabel = newLabel();
                const conditionLabel = newLabel();

                emit(startLabel + ":");

                loopStack.push({
                    breakLabel: endLabel,
                    continueLabel: conditionLabel
                });

                statement(node.body);
                loopStack.pop();

                emit(conditionLabel + ":");

                const condition = expression(node.condition);
                emit("if " + condition + " goto " + startLabel);
                emit(endLabel + ":");
                break;
            }

            case "ForStatement": {
                const startLabel = newLabel();
                const updateLabel = newLabel();
                const endLabel = newLabel();

                if (node.initializer) {
                    if (node.initializer.type === "VariableDeclaration") {
                        statement(node.initializer);
                    } else {
                        expression(node.initializer);
                    }
                }

                emit(startLabel + ":");

                if (node.condition) {
                    const condition = expression(node.condition);
                    emit("ifFalse " + condition + " goto " + endLabel);
                }

                loopStack.push({
                    breakLabel: endLabel,
                    continueLabel: updateLabel
                });

                statement(node.body);
                loopStack.pop();

                emit(updateLabel + ":");

                if (node.update) {
                    expression(node.update);
                }

                emit("goto " + startLabel);
                emit(endLabel + ":");
                break;
            }

            case "BreakStatement":
                if (loopStack.length) {
                    emit("goto " +
                        loopStack[loopStack.length - 1].breakLabel);
                }
                break;

            case "ContinueStatement":
                if (loopStack.length) {
                    emit("goto " +
                        loopStack[loopStack.length - 1].continueLabel);
                }
                break;

            default:
                emit("# Unsupported statement: " + node.type);
                break;
        }
    }

    function declaration(node) {
        if (!node) return;

        if (node.type === "FunctionDeclaration") {
            const generatedName = getFunctionName(node);

            emit("");
            emit("FUNCTION " + generatedName + ":");

            (node.parameters || []).forEach(function (parameter) {
                emit("# parameter " + parameter.name +
                    " : " + parameter.dataType);
            });

            statement(node.body);
            emit("END FUNCTION " + generatedName);
        } else if (node.type === "ClassDeclaration") {
            (node.members || []).forEach(function (member) {
                if (member.type === "FunctionDeclaration") {
                    declaration(member);
                }
            });
        } else if (node.type === "VariableDeclaration") {
            statement(node);
        }
    }

    try {
        (ast.declarations || []).forEach(declaration);

        return {
            success: true,
            language: language,
            instructions: instructions,
            code: instructions.join("\n"),
            totalInstructions: instructions.filter(line => String(line).trim() !== "").length,
            totalTemporaries: tempCount,
            totalLabels: labelCount,
            message: "Intermediate code generated successfully."
        };
    } catch (error) {
        return {
            success: false,
            language: language,
            instructions: [],
            code: "",
            totalInstructions: 0,
            message: "Intermediate code generation failed: " +
                error.message
        };
    }
}

module.exports = { generateIntermediateCode };
