function optimizeIntermediateCode(intermediateCode) {
    if (!intermediateCode || intermediateCode.success !== true) {
        return {
            success: false,
            instructions: [],
            code: "",
            totalInstructions: 0,
            optimizations: {},
            message: "Optimization skipped because intermediate code generation did not succeed."
        };
    }

    const original = (intermediateCode.instructions || []).slice();
    let instructions = original.slice();

    const stats = {
        constantFolding: 0,
        constantPropagation: 0,
        deadTemporaries: 0
    };

    const constants = new Map();
    const streamTemporaries = new Set();

    function clearConstants() {
        constants.clear();
    }

    function replaceConstants(text) {
        return text.replace(/\b[A-Za-z_][A-Za-z0-9_]*\b/g, name => {
            return constants.has(name)
                ? constants.get(name)
                : name;
        });
    }

    function replaceAndCountConstants(text) {
        const updated = replaceConstants(text);

        if (updated !== text) {
            stats.constantPropagation++;
        }

        return updated;
    }

    function foldExpression(text) {
        const expression = text.trim();

        const match = expression.match(
            /^(-?\d+)\s*(\+|-|\*)\s*(-?\d+)$/
        );

        if (!match) return expression;

        const left = Number(match[1]);
        const operator = match[2];
        const right = Number(match[3]);

        let result;

        if (operator === "+") result = left + right;
        else if (operator === "-") result = left - right;
        else if (operator === "*") result = left * right;

        // Keep folding conservative: only safe signed 32-bit integer results.
        if (
            !Number.isSafeInteger(result) ||
            result < -2147483648 ||
            result > 2147483647
        ) {
            return expression;
        }

        stats.constantFolding++;
        return String(result);
    }

    function optimizeInstruction(line) {
        const trimmed = line.trim();

        if (!trimmed) return line;

        // Function boundaries and labels begin new basic blocks.
        if (
            /^FUNCTION\b/.test(trimmed) ||
            /^END FUNCTION\b/.test(trimmed) ||
            /^[A-Za-z_][A-Za-z0-9_]*:$/.test(trimmed)
        ) {
            clearConstants();
            return line;
        }

        // Comments and parameter declarations are not executable expressions.
        if (trimmed.startsWith("#")) return line;

        // Conditional branches: substitute only within the current block.
        if (/^ifFalse\s+/.test(trimmed)) {
            const updated = trimmed.replace(
                /^ifFalse\s+(.+?)\s+goto\s+(\S+)$/,
                (_, condition, label) =>
                    "ifFalse " + replaceAndCountConstants(condition) + " goto " + label
            );

            clearConstants();
            return updated;
        }

        if (/^if\s+/.test(trimmed)) {
            const updated = trimmed.replace(
                /^if\s+(.+?)\s+goto\s+(\S+)$/,
                (_, condition, label) =>
                    "if " + replaceAndCountConstants(condition) + " goto " + label
            );

            clearConstants();
            return updated;
        }

        if (/^goto\s+/.test(trimmed)) {
            clearConstants();
            return line;
        }

        if (/^return(?:\s+|$)/.test(trimmed)) {
            const value = trimmed.replace(/^return\s*/, "");
            return value
                ? "return " + replaceAndCountConstants(value)
                : "return";
        }

        if (/^param\s+/.test(trimmed)) {
            return "param " + replaceAndCountConstants(
                trimmed.replace(/^param\s+/, "")
            );
        }

        const assignment = trimmed.match(
            /^([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.+)$/
        );

        if (!assignment) {
            if (/=\s*call\b/.test(trimmed)) {
                clearConstants();
            }
            return line;
        }

        const target = assignment[1];
        let value = assignment[2].trim();

        // Preserve C++ cout stream operations and their temporary chain.
        const streamStart = value.match(/^cout\s*<<\s*(.+)$/);
        const streamContinuation = value.match(
            /^([A-Za-z_][A-Za-z0-9_]*)\s*<<\s*(.+)$/
        );

        if (streamStart) {
            streamTemporaries.add(target);
            return line;
        }

        if (
            streamContinuation &&
            streamTemporaries.has(streamContinuation[1])
        ) {
            streamTemporaries.add(target);
            return line;
        }

        // Calls and allocations may have side effects.
        if (
            /\bcall\b/.test(value) ||
            /\bnew\b/.test(value) ||
            /\bnewarray\b/.test(value)
        ) {
            clearConstants();
            return line;
        }

        const updatedValue = replaceAndCountConstants(value);

        value = foldExpression(updatedValue);

        // An assignment changes the previous value of its target.
        constants.delete(target);

        if (/^-?\d+$/.test(value)) {
            const number = Number(value);

            if (
                Number.isSafeInteger(number) &&
                number >= -2147483648 &&
                number <= 2147483647
            ) {
                constants.set(target, value);
            }
        }

        return target + " = " + value;
    }

    function removeDeadTemporaries(lines) {
        let current = lines.slice();
        let changed = true;

        while (changed) {
            changed = false;

            const usage = new Map();

            current.forEach(line => {
                const assignment = line.trim().match(
                    /^(t\d+)\s*=\s*(.*)$/
                );

                const searchable = assignment
                    ? assignment[2]
                    : line;

                const matches = searchable.match(/\bt\d+\b/g) || [];

                matches.forEach(name => {
                    usage.set(name, (usage.get(name) || 0) + 1);
                });
            });

            current = current.filter(line => {
                const match = line.trim().match(
                    /^(t\d+)\s*=\s*(.+)$/
                );

                if (!match) return true;

                const name = match[1];
                const value = match[2].trim();

                // Stream temporaries represent visible output side effects.
                if (streamTemporaries.has(name)) {
                    return true;
                }

                // Never remove calls, allocations, array access or member access.
                if (
                    /\bcall\b|\bnew\b|\bnewarray\b/.test(value) ||
                    /[\[\].]/.test(value)
                ) {
                    return true;
                }

                // Only remove simple, side-effect-free temporary calculations.
                if (!/^[A-Za-z0-9_+\-*/%<>=!&|()\s]+$/.test(value)) {
                    return true;
                }

                if ((usage.get(name) || 0) === 0) {
                    stats.deadTemporaries++;
                    changed = true;
                    return false;
                }

                return true;
            });
        }

        return current;
    }

    try {
        instructions = instructions.map(optimizeInstruction);
        instructions = removeDeadTemporaries(instructions);

        const optimized = instructions.filter(line => line.trim() !== "");

        return {
            success: true,
            language: intermediateCode.language,
            instructions,
            code: instructions.join("\n"),
            totalInstructions: optimized.length,
            originalInstructions: original.filter(line => line.trim() !== "").length,
            optimizations: stats,
            totalOptimizations:
                stats.constantFolding +
                stats.constantPropagation +
                stats.deadTemporaries,
            message: "Intermediate code optimization completed."
        };
    } catch (error) {
        return {
            success: false,
            language: intermediateCode.language,
            instructions: [],
            code: "",
            totalInstructions: 0,
            optimizations: stats,
            message: "Optimization failed: " + error.message
        };
    }
}

module.exports = { optimizeIntermediateCode };
