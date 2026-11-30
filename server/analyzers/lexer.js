
"use strict";

// CompileX - Multi-language lexical analyzer
// Supported educational subsets: C, C++, Java

const KEYWORDS = {
    c: new Set(`
        auto break case char const continue default do double else enum
        extern float for goto if inline int long register restrict return
        short signed sizeof static struct switch typedef union unsigned
        void volatile while _Alignas _Alignof _Atomic _Bool _Complex
        _Generic _Imaginary _Noreturn _Static_assert _Thread_local
    `.trim().split(/\s+/)),

    cpp: new Set(`
        alignas alignof asm auto bool break case catch char char8_t
        char16_t char32_t class const constexpr consteval constinit
        const_cast continue co_await co_return co_yield decltype
        default delete do double dynamic_cast else enum explicit export
        extern false float for friend goto if inline int long mutable
        namespace new noexcept nullptr operator private protected public
        register reinterpret_cast requires return short signed sizeof
        static static_assert static_cast struct switch template this
        thread_local throw true try typedef typeid typename union unsigned
     using virtual override void volatile wchar_t while concept consteval
        import module
    `.trim().split(/\s+/)),

    java: new Set(`
        abstract assert boolean break byte case catch char class const
        continue default do double else enum extends final finally float
        for if implements import instanceof int interface long native
        new package private protected public return short static strictfp
        super switch synchronized this throw throws transient try void
        volatile while var
    `.trim().split(/\s+/))
};

const OPERATORS = {
    c: [
        "<<=", ">>=", "...", "++", "--", "->", "&&", "||",
        "<=", ">=", "==", "!=", "*=", "/=", "%=", "+=", "-=",
        "&=", "^=", "|=", "<<", ">>",
        "+", "-", "*", "/", "%", "=", "<", ">", "!", "&",
        "|", "^", "~", "?", ":", ".", "#"
    ],

    cpp: [
        "->*", "<<=", ">>=", "<=>", "...", ".*", "++", "--",
        "->", "&&", "||", "<=", ">=", "==", "!=", "*=", "/=",
        "%=", "+=", "-=", "&=", "^=", "|=", "<<", ">>", "::",
        "##", "+", "-", "*", "/", "%", "=", "<", ">", "!",
        "&", "|", "^", "~", "?", ":", ".", "#"
    ],

    java: [
        ">>>=", ">>=", "<<=", ">>>", "++", "--", "&&", "||",
        "<=", ">=", "==", "!=", "*=", "/=", "%=", "+=", "-=",
        "&=", "^=", "|=", "<<", ">>", "->", "::",
        "+", "-", "*", "/", "%", "=", "<", ">", "!",
        "&", "|", "^", "~", "?", ":", ".", "@"
    ]
};

const PUNCTUATION = new Set([
    "(", ")", "{", "}", "[", "]", ";", ","
]);

const IDENTIFIER_START = /^[_\p{ID_Start}]$/u;
const IDENTIFIER_PART = /^[_\p{ID_Continue}]$/u;

function isIdentifierStart(char, language) {
    if (!char) return false;

    if (language === "java" && char === "$") {
        return true;
    }

    return IDENTIFIER_START.test(char);
}

function isIdentifierPart(char, language) {
    if (!char) return false;

    if (language === "java" && char === "$") {
        return true;
    }

    return IDENTIFIER_PART.test(char);
}

function getNumberPattern(language) {
    // Common numeric forms for the supported educational subsets.
    if (language === "java") {
        return [
            {
                type: "FLOAT_LITERAL",
                regex: /^(?:(?:[0-9](?:[0-9_]*[0-9])?\.[0-9_]*|\.[0-9](?:[0-9_]*[0-9])?)(?:[eE][+-]?[0-9](?:[0-9_]*[0-9])?)?|[0-9](?:[0-9_]*[0-9])?[eE][+-]?[0-9](?:[0-9_]*[0-9])?)[fFdD]?/
            },
            {
                type: "FLOAT_LITERAL",
                regex: /^(?:[0-9](?:[0-9_]*[0-9])?)[fFdD]/
            },
            {
                type: "FLOAT_LITERAL",
                regex: /^0[xX](?:[0-9a-fA-F](?:[0-9a-fA-F_]*[0-9a-fA-F])?)(?:\.[0-9a-fA-F_]*)?[pP][+-]?[0-9](?:[0-9_]*[0-9])?[fFdD]?/
            },
            {
                type: "INTEGER_LITERAL",
                regex: /^0[xX][0-9a-fA-F](?:[0-9a-fA-F_]*[0-9a-fA-F])?[lL]?/
            },
            {
                type: "INTEGER_LITERAL",
                regex: /^0[bB][01](?:[01_]*[01])?[lL]?/
            },
            {
                type: "INTEGER_LITERAL",
                regex: /^[0-9](?:[0-9_]*[0-9])?[lL]?/
            }
        ];
    }

    return [
        {
            type: "FLOAT_LITERAL",
            regex: /^0[xX](?:[0-9a-fA-F]+(?:\.[0-9a-fA-F]*)?|\.[0-9a-fA-F]+)[pP][+-]?[0-9]+[fFlL]?/
        },
        {
            type: "FLOAT_LITERAL",
            regex: /^(?:(?:[0-9]+\.[0-9]*|\.[0-9]+)(?:[eE][+-]?[0-9]+)?|[0-9]+[eE][+-]?[0-9]+)[fFlL]?/
        },
        {
            type: "INTEGER_LITERAL",
            regex: /^0[xX][0-9a-fA-F]+(?:[uU](?:ll|LL|l|L)?|(?:ll|LL|l|L)[uU]?)?/
        },
        {
            type: "INTEGER_LITERAL",
            regex: /^0[bB][01]+(?:[uU](?:ll|LL|l|L)?|(?:ll|LL|l|L)[uU]?)?/
        },
        {
            type: "INTEGER_LITERAL",
            regex: /^0[0-7]*(?:[uU](?:ll|LL|l|L)?|(?:ll|LL|l|L)[uU]?)?/
        },
        {
            type: "INTEGER_LITERAL",
            regex: /^[1-9][0-9]*(?:[uU](?:ll|LL|l|L)?|(?:ll|LL|l|L)[uU]?)?/
        },
        {
            type: "INTEGER_LITERAL",
            regex: /^0(?:[uU](?:ll|LL|l|L)?|(?:ll|LL|l|L)[uU]?)?/
        }
    ];
}

function tokenize(sourceCode, language) {
    if (typeof sourceCode !== "string") {
        throw new TypeError("Source code must be a string.");
    }

    if (!["c", "cpp", "java"].includes(language)) {
        throw new Error("Unsupported language: " + language);
    }

    const tokens = [];
    const errors = [];

    const operators = [...OPERATORS[language]]
        .sort((a, b) => b.length - a.length);

    const numberPatterns = getNumberPattern(language);

    let index = 0;
    let line = 1;
    let column = 1;

    function peek(offset = 0) {
        return sourceCode[index + offset] || "";
    }

    function startsWith(value) {
        return sourceCode.startsWith(value, index);
    }

    function advance() {
        const char = sourceCode[index];

        if (!char) return "";

        index++;

        if (char === "\n") {
            line++;
            column = 1;
        } else {
            column++;
        }

        return char;
    }

    function advanceText(length) {
        let value = "";

        for (let count = 0; count < length; count++) {
            value += advance();
        }

        return value;
    }

    function addToken(type, value, startLine, startColumn) {
        tokens.push({
            type,
            value,
            line: startLine,
            column: startColumn
        });
    }

    function addError(message, errorLine = line, errorColumn = column) {
        errors.push({
            message,
            line: errorLine,
            column: errorColumn
        });
    }

    function readIdentifier() {
        const startLine = line;
        const startColumn = column;

        let value = "";

        while (index < sourceCode.length) {
            const char = peek();

            if (!isIdentifierPart(char, language)) {
                break;
            }

            value += advance();
        }

        let type = "IDENTIFIER";

        if (KEYWORDS[language].has(value)) {
            type = "KEYWORD";
        } else if (
            language === "java" &&
            ["true", "false"].includes(value)
        ) {
            type = "BOOLEAN_LITERAL";
        } else if (language === "java" && value === "null") {
            type = "NULL_LITERAL";
        }

        addToken(type, value, startLine, startColumn);
    }

    function readNumber() {
        const startLine = line;
        const startColumn = column;
        const remaining = sourceCode.slice(index);

        let matched = null;

        for (const pattern of numberPatterns) {
            const result = remaining.match(pattern.regex);

            if (result && (!matched || result[0].length > matched.value.length)) {
                matched = {
                    type: pattern.type,
                    value: result[0]
                };
            }
        }

        if (!matched) {
            addError("Invalid numeric literal.");
            advance();
            return;
        }

        // Reject malformed suffixes such as 123abc.
        const next = remaining[matched.value.length] || "";

        if (
            /[A-Za-z_$]/.test(next) &&
            !(language !== "java" && /[uUlLfF]/.test(next))
        ) {
            let invalid = matched.value;

            while (
                index + invalid.length < sourceCode.length &&
                /[A-Za-z0-9_$]/.test(sourceCode[index + invalid.length])
            ) {
                invalid += sourceCode[index + invalid.length];
            }

            addError(
                `Invalid numeric literal '${invalid}'.`,
                startLine,
                startColumn
            );

            advanceText(invalid.length);
            return;
        }

        advanceText(matched.value.length);

        addToken(
            matched.type,
            matched.value,
            startLine,
            startColumn
        );
    }

    function readComment() {
        const startLine = line;
        const startColumn = column;

        // Single-line comment
        if (startsWith("//")) {
            let value = advanceText(2);

            while (index < sourceCode.length && peek() !== "\n") {
                value += advance();
            }

            addToken("COMMENT", value, startLine, startColumn);
            return;
        }

        // Multiline comment
        if (startsWith("/*")) {
            let value = advanceText(2);
            let closed = false;

            while (index < sourceCode.length) {
                if (startsWith("*/")) {
                    value += advanceText(2);
                    closed = true;
                    break;
                }

                value += advance();
            }

            addToken("COMMENT", value, startLine, startColumn);

            if (!closed) {
                addError(
                    "Unterminated block comment.",
                    startLine,
                    startColumn
                );
            }
        }
    }

    function readPreprocessor() {
        const startLine = line;
        const startColumn = column;

        let value = "";

        while (index < sourceCode.length) {
            let continued = false;

            while (index < sourceCode.length && peek() !== "\n") {
                const char = advance();
                value += char;

                if (char === "\\" && peek() === "\n") {
                    value += advance();
                    continued = true;
                }
            }

            if (!continued) break;
        }

        addToken(
            "PREPROCESSOR_DIRECTIVE",
            value,
            startLine,
            startColumn
        );
    }

    function readQuotedLiteral() {
        const startLine = line;
        const startColumn = column;

        // C++ raw strings: R"delimiter(content)delimiter"
        // Also supports u8R, uR, UR and LR prefixes.
        if (language === "cpp") {
            const rawPrefix = sourceCode
                .slice(index)
                .match(/^(?:u8|u|U|L)?R"/);

            if (rawPrefix) {
                let value = advanceText(rawPrefix[0].length);
                let delimiter = "";

                while (
                    index < sourceCode.length &&
                    peek() !== "(" &&
                    delimiter.length <= 16
                ) {
                    delimiter += advance();
                }

                if (
                    peek() !== "(" ||
                    /[\s\\()]/.test(delimiter)
                ) {
                    addError(
                        "Invalid C++ raw string delimiter.",
                        startLine,
                        startColumn
                    );

                    addToken(
                        "STRING_LITERAL",
                        value + delimiter,
                        startLine,
                        startColumn
                    );
                    return;
                }

                value += delimiter + advance();

                const ending = ")" + delimiter + '"';
                const endingIndex = sourceCode.indexOf(ending, index);

                if (endingIndex === -1) {
                    value += advanceText(sourceCode.length - index);

                    addToken(
                        "STRING_LITERAL",
                        value,
                        startLine,
                        startColumn
                    );

                    addError(
                        "Unterminated C++ raw string literal.",
                        startLine,
                        startColumn
                    );
                    return;
                }

                value += advanceText(endingIndex - index);
                value += advanceText(ending.length);

                addToken(
                    "STRING_LITERAL",
                    value,
                    startLine,
                    startColumn
                );
                return;
            }
        }

        // C/C++ literal prefixes and ordinary Java literals.
        let prefix = "";

        const prefixMatch = sourceCode
            .slice(index)
            .match(/^(?:u8|u|U|L)(?=["'])/);

        if (
            prefixMatch &&
            language !== "java"
        ) {
            prefix = advanceText(prefixMatch[0].length);
        }

        const quote = peek();

        // Java text blocks
        if (language === "java" && startsWith('"""')) {
            let value = advanceText(3);
            let closed = false;

            while (index < sourceCode.length) {
                if (startsWith('"""')) {
                    value += advanceText(3);
                    closed = true;
                    break;
                }

                if (peek() === "\\" && peek(1)) {
                    value += advance();
                    value += advance();
                } else {
                    value += advance();
                }
            }

            addToken(
                "TEXT_BLOCK",
                value,
                startLine,
                startColumn
            );

            if (!closed) {
                addError(
                    "Unterminated Java text block.",
                    startLine,
                    startColumn
                );
            }

            return;
        }

        let value = prefix + advance();
        let closed = false;

        while (index < sourceCode.length) {
            const char = peek();

            if (char === "\n") {
                break;
            }

            if (char === "\\") {
                value += advance();

                if (index < sourceCode.length) {
                    value += advance();
                }

                continue;
            }

            if (char === quote) {
                value += advance();
                closed = true;
                break;
            }

            value += advance();
        }

        const type = quote === '"'
            ? "STRING_LITERAL"
            : "CHAR_LITERAL";

        addToken(type, value, startLine, startColumn);

        if (!closed) {
            addError(
                `Unterminated ${quote === '"' ? "string" : "character"} literal.`,
                startLine,
                startColumn
            );
        }

        if (language === "java" && quote === "'" && closed) {
            const content = value.slice(1, -1);

            if (!content || content.length > 2) {
                addError(
                    "Java character literal must contain one character or one escape sequence.",
                    startLine,
                    startColumn
                );
            }
        }
    }

    function readOperatorOrPunctuation() {
        const startLine = line;
        const startColumn = column;

        const operator = operators.find(item => startsWith(item));

        if (operator) {
            advanceText(operator.length);

            addToken(
                "OPERATOR",
                operator,
                startLine,
                startColumn
            );
            return true;
        }

        const char = peek();

        if (PUNCTUATION.has(char)) {
            advance();

            addToken(
                "PUNCTUATION",
                char,
                startLine,
                startColumn
            );
            return true;
        }

        return false;
    }

    function isAtLineStart() {
        const previousNewline = sourceCode.lastIndexOf("\n", index - 1);
        const beginning = previousNewline + 1;

        return sourceCode.slice(beginning, index).trim() === "";
    }

    while (index < sourceCode.length) {
        const char = peek();

        // Ignore whitespace
        if (/\s/.test(char)) {
            advance();
            continue;
        }

        // Comments
        if (startsWith("//") || startsWith("/*")) {
            readComment();
            continue;
        }

        // C and C++ preprocessor directive
        if (
            language !== "java" &&
            char === "#" &&
            isAtLineStart()
        ) {
            readPreprocessor();
            continue;
        }

        // Strings and character literals
        const literalPrefix = sourceCode
            .slice(index)
            .match(/^(?:u8|u|U|L)?(?=["'])/);

        const cppRawPrefix = language === "cpp" &&
            /^(?:u8|u|U|L)?R"/.test(sourceCode.slice(index));

        if (
            char === '"' ||
            char === "'" ||
            literalPrefix ||
            cppRawPrefix
        ) {
            readQuotedLiteral();
            continue;
        }

        // Identifiers and keywords
        if (isIdentifierStart(char, language)) {
            readIdentifier();
            continue;
        }

        // Numeric literals
        if (/[0-9]/.test(char)) {
            readNumber();
            continue;
        }

        // Operators and punctuation
        if (readOperatorOrPunctuation()) {
            continue;
        }

        // Unknown character
        addError(
            `Unrecognized character '${char}'.`,
            line,
            column
        );

        advance();
    }

    return {
        success: errors.length === 0,
        language,
        tokens,
        errors,
        totalTokens: tokens.length,
        totalErrors: errors.length
    };
}

module.exports = { tokenize };
