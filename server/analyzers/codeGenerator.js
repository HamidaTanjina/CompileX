function generateTargetCode(optimization) {
    if (!optimization || optimization.success !== true) {
        return {
            success: false,
            target: "CompileX Educational Register Machine",
            instructions: [],
            code: "",
            totalInstructions: 0,
            unsupportedInstructions: [],
            message: "Code generation skipped because optimization did not succeed."
        };
    }

    const source = optimization.instructions || [];
    const output = [];
    const unsupported = [];
    const streamTemporaries = new Set();
    const stringTemporaries = new Set();

    function emit(text) {
        output.push(text);
    }

    function operand(value, register) {
        value = value.trim();

        if (/^-?\d+$/.test(value)) {
            emit("LOADI " + register + ", " + value);
        } else if (/^-?(?:(?:\d+\.\d*|\.\d+)(?:[eE][+-]?\d+)?|\d+[eE][+-]?\d+)$/.test(value)) {
            emit("LOADF " + register + ", " + value);
        } else if (/^"(?:\\.|[^"\\])*"$/.test(value)) {
            try {
                const parsed = JSON.parse(value);
                emit("LOADS " + register + ", " + JSON.stringify(parsed));
            } catch (error) {
                return false;
            }
        } else if (/^([A-Za-z_][A-Za-z0-9_]*)\s*\[\s*(.+)\s*\]$/.test(value)) {
            const arrayMatch = value.match(/^([A-Za-z_][A-Za-z0-9_]*)\s*\[\s*(.+)\s*\]$/);

            if (!operand(arrayMatch[2], "R3")) {
                return false;
            }

            emit("LOAD_INDEX " + register + ", " + arrayMatch[1] + ", R3");
        } else if (/^[A-Za-z_][A-Za-z0-9_]*$/.test(value)) {
            emit("LOAD " + register + ", " + value);
        } else {
            return false;
        }

        return true;
    }

    function store(target, register) {
        if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(target)) {
            return false;
        }

        emit("STORE " + target + ", " + register);
        return true;
    }

    function emitStreamValue(value) {
        value = value.trim();

        if (value === "endl" || value === "std::endl") {
            emit("NEWLINE");
            return true;
        }

        if (/^"(?:\\.|[^"\\])*"$/.test(value)) {
            try {
                const parsed = JSON.parse(value);
                emit("PRINTS " + JSON.stringify(parsed));
                return true;
            } catch (error) {
                return false;
            }
        }

        if (operand(value, "R0")) {
            emit("PRINT R0");
            return true;
        }

        return false;
    }

    function translateAssignment(line) {
        // Array element assignment: numbers[i] = value
        const arrayAssignment = line.match(
            /^([A-Za-z_][A-Za-z0-9_]*)\s*\[\s*(.+?)\s*\]\s*=\s*(.+)$/
        );

        if (arrayAssignment) {
            if (!operand(arrayAssignment[2], "R3")) return false;
            if (!operand(arrayAssignment[3], "R2")) return false;

            emit("STORE_INDEX " + arrayAssignment[1] + ", R3, R2");
            return true;
        }

        const match = line.match(
            /^([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.+)$/
        );

        if (!match) return false;

        const target = match[1];
        const value = match[2].trim();

        // Default initialization for variables and arrays.
        if (value === "default") {
            emit("DEFAULT " + target);
            return true;
        }

        // Array allocation: newarray int 5
        const arrayAllocation = value.match(
            /^newarray\s+([A-Za-z_][A-Za-z0-9_]*)\s+(.+)$/
        );

        if (arrayAllocation) {
            if (!operand(arrayAllocation[2], "R1")) {
                return false;
            }

            emit("NEWARRAY R2, " + arrayAllocation[1] + ", R1");

            return store(target, "R2");
        }

        // C++ cout stream output: initial operation.
        const streamStart = value.match(/^cout\s*<<\s*(.+)$/);

        if (streamStart) {
            if (!emitStreamValue(streamStart[1])) {
                return false;
            }

            streamTemporaries.add(target);
            return true;
        }

        // C++ cout stream output: continuation of an existing stream.
        const streamContinuation = value.match(
            /^([A-Za-z_][A-Za-z0-9_]*)\s*<<\s*(.+)$/
        );

        if (
            streamContinuation &&
            streamTemporaries.has(streamContinuation[1])
        ) {
            if (!emitStreamValue(streamContinuation[2])) {
                return false;
            }

            streamTemporaries.add(target);
            return true;
        }

        // Function calls
        const call = value.match(/^call\s+([A-Za-z_][A-Za-z0-9_.]*)\s*,\s*(\d+)$/);

      if (call) {
    emit("CALL " + call[1] + ", " + call[2]);

    // Void functions do not produce a return value.
    if (call[1] !== "System.out.println") {
        emit("STORE " + target + ", RET");
    }

    return true;
}
        // Binary operations
        const binary = value.match(
            /^(.+?)\s*(==|!=|<=|>=|&&|\|\||<<|>>|[+\-*\/%<>])\s*(.+)$/
        );

        if (binary) {
            const left = binary[1].trim();
            const operator = binary[2];
            const right = binary[3].trim();

          // String concatenation with literals or known string variables.
if (
    operator === "+" &&
    (
        /^"(?:\\.|[^"\\])*"$/.test(left) ||
        stringTemporaries.has(left)
    )
) {
    if (!operand(left, "R0")) {
        return false;
    }

    if (!operand(right, "R1")) {
        return false;
    }

    emit("CONCAT R2, R0, R1");

    stringTemporaries.add(target);

    return store(target, "R2");
}
              

            const operations = {
                "+": "ADD",
                "-": "SUB",
                "*": "MUL",
                "/": "DIV",
                "%": "MOD",
                "==": "CMP_EQ",
                "!=": "CMP_NE",
                "<": "CMP_LT",
                ">": "CMP_GT",
                "<=": "CMP_LE",
                ">=": "CMP_GE",
                "&&": "AND",
                "||": "OR",
                "<<": "SHL",
                ">>": "SHR"
            };

            if (!operations[operator]) return false;

            if (!operand(left, "R0")) return false;
            if (!operand(right, "R1")) return false;

            emit(operations[operator] + " R2, R0, R1");

            return store(target, "R2");
        }

        // Unary operations
        const unary = value.match(/^(!|-|\+|~)\s*(.+)$/);

        if (unary) {
            const operations = {
                "!": "NOT",
                "-": "NEG",
                "+": "POS",
                "~": "BITNOT"
            };

            if (!operand(unary[2], "R0")) return false;

            emit(operations[unary[1]] + " R1, R0");

            return store(target, "R1");
        }

       if (operand(value, "R0")) {
    if (/^"(?:\\.|[^"\\])*"$/.test(value)) {
        stringTemporaries.add(target);
    } else {
        stringTemporaries.delete(target);
    }

    return store(target, "R0");
}
        return false;
    }

    try {
        for (const originalLine of source) {
            const line = originalLine.trim();

            if (!line) continue;

            // Function start
            let match = line.match(/^FUNCTION\s+([A-Za-z_][A-Za-z0-9_]*):$/);

         if (match) {
    streamTemporaries.clear();
    stringTemporaries.clear();

    emit("FUNC " + match[1]);
    continue;
}

            // Function end
            match = line.match(/^END FUNCTION\s+([A-Za-z_][A-Za-z0-9_]*)$/);

           if (match) {
    emit("ENDFUNC " + match[1]);

    streamTemporaries.clear();
    stringTemporaries.clear();

    continue;
}

            // Parameter information
            if (line.startsWith("#")) {
                emit("; " + line.slice(1).trim());
                continue;
            }

            // Labels
            match = line.match(/^([A-Za-z_][A-Za-z0-9_]*):$/);

            if (match) {
                emit(match[1] + ":");
                continue;
            }

            // Unconditional jump
            match = line.match(/^goto\s+([A-Za-z_][A-Za-z0-9_]*)$/);

            if (match) {
                emit("JMP " + match[1]);
                continue;
            }

            // Conditional jump
            match = line.match(
                /^(ifFalse|if)\s+(.+?)\s+goto\s+([A-Za-z_][A-Za-z0-9_]*)$/
            );

            if (match) {
                if (!operand(match[2], "R0")) {
                    unsupported.push(originalLine);
                    continue;
                }

                emit((match[1] === "ifFalse" ? "JZ " : "JNZ ") +
                    "R0, " + match[3]);
                continue;
            }

            // Function parameter
            match = line.match(/^param\s+(.+)$/);

            if (match) {
                if (!operand(match[1], "R0")) {
                    unsupported.push(originalLine);
                    continue;
                }

                emit("PUSH R0");
                continue;
            }

            // Return
            match = line.match(/^return(?:\s+(.+))?$/);

            if (match) {
                if (match[1]) {
                    if (!operand(match[1], "R0")) {
                        unsupported.push(originalLine);
                        continue;
                    }

                    emit("SETRET R0");
                }

                emit("RET");
                continue;
            }
// Assignment, arithmetic, unary operation, or call
const checkpoint = output.length;

if (translateAssignment(line)) {
    continue;
}

// Remove partially generated instructions if translation fails.
output.length = checkpoint;

// Unsupported instruction
unsupported.push(originalLine);
        }
        return {
            success: unsupported.length === 0,
            target: "CompileX Educational Register Machine",
            instructions: output,
            code: output.join("\n"),
            totalInstructions: output.length,
            unsupportedInstructions: unsupported,
            totalUnsupported: unsupported.length,
            message: unsupported.length === 0
                ? "Educational target code generated successfully."
                : "Code generation completed with unsupported instructions."
        };

    } catch (error) {
        return {
            success: false,
            target: "CompileX Educational Register Machine",
            instructions: [],
            code: "",
            totalInstructions: 0,
            unsupportedInstructions: [],
            totalUnsupported: 0,
            message: "Code generation failed: " + error.message
        };
    }
}

module.exports = { generateTargetCode };
