# CompileX – Educational Compiler

CompileX is an educational compiler platform developed to demonstrate the major phases of compiler design. It provides an interactive coding environment where users can write source code, analyze it through compiler phases, identify errors, generate intermediate code, optimize code, and view target instructions.

The project aims to make compiler concepts easier to understand through practical implementation and visual reports.

---

## Table of Contents

- [Project Overview](#project-overview)
- [Features](#features)
- [Supported Languages](#supported-languages)
- [Compiler Architecture](#compiler-architecture)
- [Technologies Used](#technologies-used)
- [Project Structure](#project-structure)
- [Requirements](#requirements)
- [Installation and Setup](#installation-and-setup)
- [How to Use](#how-to-use)
- [Compiler Phases](#compiler-phases)
- [Example Program](#example-program)
- [API Endpoints](#api-endpoints)
- [Error Handling](#error-handling)
- [Limitations](#limitations)
- [Future Improvements](#future-improvements)
- [Author](#author)

---

## Project Overview

CompileX demonstrates how source code moves through the different stages of a compiler.

Users can write programs in the code editor and examine the results of individual compiler phases. The platform provides reports for lexical, syntax, and semantic analysis, along with intermediate code, optimization results, and educational target instructions.

CompileX is designed as a learning tool for students studying compiler design and programming language concepts.

## Features

- **Multi-language support:** Supports implemented subsets of C, C++, and Java.
- **Code Editor:** Provides an interactive editor powered by Monaco Editor.
- **Lexical Analysis:** Identifies tokens and detects invalid characters.
- **Syntax Analysis:** Checks source code against the supported grammar.
- **Abstract Syntax Tree:** Builds an AST to represent program structure.
- **Semantic Analysis:** Checks variable declarations, data types, scopes, function arguments, and return types.
- **Symbol Table:** Displays information about identifiers, variables, functions, and scopes.
- **Intermediate Code Generation:** Generates Three-Address Code (TAC).
- **Code Optimization:** Applies supported optimization techniques.
- **Target Code Generation:** Generates instructions for the CompileX Educational Register Machine.
- **Code Execution:** Compiles and executes supported C, C++, and Java programs.
- **Interactive Input:** Supports programs that require user input during execution.
- **Error Reporting:** Displays errors detected during the compiler analysis phases.

## Supported Languages

CompileX provides support for implemented language features of:

| Language | Compiler Tool |
|---|---|
| C | GCC |
| C++ | G++ |
| Java | JDK |

**Note:** CompileX supports an educational subset of these languages. It does not implement every feature of the official C, C++, or Java language standards.

## Compiler Architecture

CompileX follows six main compiler phases:

1. Lexical Analysis
2. Syntax Analysis
3. Semantic Analysis
4. Intermediate Code Generation
5. Code Optimization
6. Target Code Generation

### Compiler Pipeline

```text
        Source Code
             |
             v
      Lexical Analysis
             |
             v
      Syntax Analysis
             |
             v
     Semantic Analysis
             |
             v
 Intermediate Code Generation
             |
             v
      Code Optimization
             |
             v
    Target Code Generation
             |
             v
       Target Instructions
```

Each phase processes the output of the previous phase and contributes to the overall compilation process.

## Technologies Used

### Frontend
- HTML5
- CSS3
- JavaScript
- Monaco Editor

### Backend
- Node.js
- Express.js

### Compiler Tools
- GCC
- G++
- Java Development Kit (JDK)

### Development Tools
- Visual Studio Code
- Git
- GitHub
- Windows PowerShell

## Project Structure

```text
CompileX/
│
├── public/
│   ├── index.html
│   ├── style.css
│   ├── app.js
│   └── images/
│
├── server/
│   ├── analyzers/
│   │   ├── lexer.js
│   │   ├── parser.js
│   │   ├── semantic.js
│   │   ├── symbolTable.js
│   │   ├── intermediate.js
│   │   ├── optimizer.js
│   │   └── codeGenerator.js
│   │
│   ├── compiler/
│   │   ├── execute.js
│   │   └── interactive.js
│   │
│   └── server.js
│
├── .gitignore
├── package.json
├── package-lock.json
└── README.md
```

*The structure above shows the main project files. Some additional files may exist in the repository.*

## Requirements

Before running CompileX, install:

1. Node.js and npm
2. GCC for C compilation
3. G++ for C++ compilation
4. Java Development Kit (JDK) for Java compilation
5. Git (for cloning the repository)

Make sure GCC, G++, and Java commands are available in your system PATH.

You can verify the installations with:

```bash
node --version
npm --version
gcc --version
g++ --version
javac --version
```

## Installation and Setup

### 1. Clone the Repository

```bash
git clone https://github.com/HamidaTanjina/CompileX.git
```

### 2. Open the Project Directory

```bash
cd CompileX
```

### 3. Install Dependencies

```bash
npm install
```

### 4. Start the Application

```bash
npm start
```

### 5. Open CompileX in Your Browser

```text
http://127.0.0.1:3000
```

The application should now be available locally on your computer.

## How to Use

1. Start the CompileX application.
2. Open the application in your browser.
3. Select the programming language.
4. Write or paste your source code into the editor.
5. Run the analysis to view the compiler phase reports.
6. Check lexical, syntax, and semantic analysis results.
7. View the generated Abstract Syntax Tree and Symbol Table.
8. Examine the Intermediate Code (TAC).
9. Review the code optimization results.
10. View the generated target instructions.
11. Execute the program and check the output.

## Compiler Phases

### 1. Lexical Analysis

Lexical analysis is the first phase of the compiler.

It reads the source code and converts it into a sequence of tokens.

Examples of tokens include:

- Keywords
- Identifiers
- Operators
- Literals
- Punctuators

It also detects invalid or unrecognized characters.

### 2. Syntax Analysis

Syntax analysis checks whether the sequence of tokens follows the grammar rules supported by CompileX.

It builds an Abstract Syntax Tree (AST) representing the structure of the source program.

Syntax errors such as missing braces, missing semicolons, and invalid expressions can be reported.

### 3. Semantic Analysis

Semantic analysis checks whether the program follows supported language rules related to meaning.

Examples of semantic checks include:

- Variable declaration
- Duplicate declaration
- Type compatibility
- Scope validation
- Function argument count
- Return type validation
- Undeclared identifier detection

### 4. Intermediate Code Generation

This phase converts the analyzed source program into an intermediate representation.

CompileX generates Three-Address Code (TAC), which represents operations using simple instructions.

Example:

```text
t1 = a + b
result = t1
return result
```

### 5. Code Optimization

Code optimization improves the intermediate representation while preserving the intended program behavior.

Supported optimization techniques include:

- Constant Folding
- Constant Propagation
- Removal of unnecessary temporary values, where supported

Example of constant propagation:

Before:

```text
x = 10
y = x
```

After:

```text
x = 10
y = 10
```

### 6. Target Code Generation

The final phase generates target instructions from the optimized intermediate representation.

CompileX generates educational instructions for its own Register Machine.

Example:

```text
LOAD R0, a
LOAD R1, b
ADD R2, R0, R1
STORE result, R2
```

These instructions demonstrate how intermediate operations can be translated into a lower-level instruction format.

## Example Program

The following C program demonstrates function calls and arithmetic operations.

```c
#include <stdio.h>

int add(int a, int b) {
    int result;
    result = a + b;
    return result;
}

int main() {
    int x;
    int y;
    int sum;

    x = 12;
    y = 20;

    sum = add(x, y);

    printf("Sum = %d\n", sum);

    return 0;
}
```

### Expected Output

```text
Sum = 32
```

This example can be used to demonstrate the compiler phases, intermediate code generation, target instruction generation, and program execution.

## API Endpoints

CompileX provides backend API endpoints for analysis and program execution.

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/health` | Checks server health |
| POST | `/api/analyze` | Analyzes source code through compiler phases |
| POST | `/api/run` | Compiles and executes source code |

### Analysis Request

Example request body:

```json
{
  "language": "c",
  "code": "#include <stdio.h>\nint main(){return 0;}"
}
```

### Execution Request

Example request body:

```json
{
  "language": "c",
  "code": "#include <stdio.h>\nint main(){return 0;}",
  "input": ""
}
```

Interactive execution is also available through dedicated session endpoints.

## Error Handling

CompileX demonstrates different categories of compiler errors.

| Error Type | Description | Example |
|---|---|---|
| Lexical Error | Invalid or unrecognized character | `@` |
| Syntax Error | Violation of grammar rules | Missing `{` |
| Semantic Error | Violation of semantic rules | Undeclared variable |
| Duplicate Declaration | Identifier declared more than once in the same scope | Duplicate variable name |
| Type Mismatch | Incompatible data types | Assigning a string to an integer |
| Return Type Mismatch | Returned value does not match the function return type | Returning a string from an integer function |
| Argument Count Mismatch | Incorrect number of function arguments | Calling a two-parameter function with one argument |

The analysis reports help users identify and understand errors in their programs.

## Limitations

- CompileX supports implemented subsets of C, C++, and Java rather than their complete language standards.
- Some advanced language constructs may not be supported by the educational parser and analyzers.
- Target code generation produces CompileX Educational Register Machine instructions, not native CPU machine code.
- Program execution depends on the required compiler tools being installed on the host computer.
- The application is primarily intended for educational and demonstration purposes.

## Future Improvements

Possible future improvements include:

- Expanding grammar support for C, C++, and Java.
- Improving syntax and semantic error recovery.
- Adding more optimization techniques.
- Supporting additional programming language constructs.
- Improving AST visualization.
- Adding more detailed compiler reports.
- Improving the user interface and execution experience.

## Author

**Hamidah Parvin Tanjina**

GitHub: [HamidaTanjina](https://github.com/HamidaTanjina)

Project Repository: [CompileX](https://github.com/HamidaTanjina/CompileX)

---

**CompileX – Write · Compile · Run**
