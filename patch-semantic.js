"use strict";

const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");

const file = path.join("server", "analyzers", "semantic.js");
const raw = fs.readFileSync(file, "utf8");
const eol = raw.includes("\r\n") ? "\r\n" : "\n";

let content = raw.replace(/\r\n/g, "\n");

function replaceOnce(oldText, newText, description) {
    const first = content.indexOf(oldText);

    if (first === -1) {
        throw new Error("STOP: Could not find: " + description);
    }

    if (content.indexOf(oldText, first + oldText.length) !== -1) {
        throw new Error("STOP: Multiple matches: " + description);
    }

    content =
        content.slice(0, first) +
        newText +
        content.slice(first + oldText.length);

    console.log("Prepared: " + description);
}

// 1. Remove stray expression.
replaceOnce(
    "isDerivedFrom\n    const parents = [",
    "    const parents = [",
    "Remove stray isDerivedFrom expression"
);

// 2. Correct variable-member lookup.
replaceOnce(
`            if (item) {
                return {
                    member,
                    access: member.access || "private",
                    declaringClass: className
                };
            }`,
`            if (item) {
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
            }`,
    "Correct class field lookup"
);

// 3. Correct method-member lookup separately.
replaceOnce(
`            if (member.name === memberName) {
                return {
                    member,
                    access: member.access || "private",
                    declaringClass: className
                };
            }`,
`            if (member.name === memberName) {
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
            }`,
    "Correct class method access"
);

// 4. Recognize C++ stream identifiers.
replaceOnce(
`    if (builtins.has(node.name) || (language === "cpp" && node.name === "flush")) {
        return "unknown";
    }`,
`    if (language === "cpp") {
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
    }`,
    "Recognize C++ stream identifiers"
);

// 5. Correct MemberExpression result type.
const memberStart = content.indexOf('case "MemberExpression":');
const indexStart = content.indexOf('case "IndexExpression":', memberStart);

if (memberStart === -1 || indexStart === -1) {
    throw new Error("STOP: MemberExpression section not found.");
}

let memberSection = content.slice(memberStart, indexStart);

const classCheck = "    if (classTable.has(className)) {";

if (!memberSection.includes(classCheck)) {
    throw new Error("STOP: Member class lookup not found.");
}

memberSection = memberSection.replace(
    classCheck,
    `    let memberResultType = "unknown";

    if (classTable.has(className)) {`
);

const foundElse = `        } else {
            const currentClass = accessContext.currentClass;`;

if (!memberSection.includes(foundElse)) {
    throw new Error("STOP: Member access validation section not found.");
}

memberSection = memberSection.replace(
    foundElse,
    `        } else {
            memberResultType =
                found.member.type === "VariableDeclaration"
                    ? found.member.dataType
                    : found.member.type === "FunctionDeclaration"
                        ? found.member.returnType || "void"
                        : "unknown";

            const currentClass = accessContext.currentClass;`
);

const finalReturn = '    return "unknown";\n}';

if (!memberSection.includes(finalReturn)) {
    throw new Error("STOP: MemberExpression final return not found.");
}

memberSection = memberSection.replace(
    finalReturn,
    "    return memberResultType;\n}"
);

content =
    content.slice(0, memberStart) +
    memberSection +
    content.slice(indexStart);

console.log("Prepared: Member expression result types");

// 6. Correct member-call operator and source locations.
const callStart = content.indexOf('case "CallExpression":');
const callEnd = content.indexOf("            default:", callStart);

if (callStart === -1 || callEnd === -1) {
    throw new Error("STOP: CallExpression section not found.");
}

let callSection = content.slice(callStart, callEnd);

const beforeCallSection = callSection;

callSection = callSection
    .replace(/node\.operator === "\."/g, 'node.callee.operator === "."')
    .replace(/node\.operator === "->"/g, 'node.callee.operator === "->"')
    .replace(/node\.propertyLine/g, "node.callee.propertyLine")
    .replace(/node\.propertyColumn/g, "node.callee.propertyColumn");

if (callSection === beforeCallSection) {
    throw new Error("STOP: No member-call references were changed.");
}

content =
    content.slice(0, callStart) +
    callSection +
    content.slice(callEnd);

console.log("Prepared: Member method call references");

// 7. Check the complete updated file before writing.
const output = content.replace(/\n/g, eol);
const tempFile = file + ".patch-check.tmp.js";

fs.writeFileSync(tempFile, output, "utf8");

const check = spawnSync(
    process.execPath,
    ["--check", tempFile],
    { encoding: "utf8" }
);

if (check.status !== 0) {
    fs.unlinkSync(tempFile);
    throw new Error(
        "STOP: Syntax check failed. Original file was not changed.\n" +
        (check.stderr || check.stdout)
    );
}

console.log("Syntax check passed.");

// 8. Create backup and only then update the original.
const backup = file + ".before-safe-patch.bak";

if (fs.existsSync(backup)) {
    fs.unlinkSync(tempFile);
    throw new Error("STOP: Backup already exists: " + backup);
}

fs.copyFileSync(file, backup);
fs.writeFileSync(file, output, "utf8");
fs.unlinkSync(tempFile);

console.log("\nSUCCESS: semantic.js updated.");
console.log("Backup: " + backup);