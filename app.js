/* Compiler Web IDE Logic & Browser-Based Compiler Engine */

// Define templates
const TEMPLATES = {
  perfect: `int x;
float y;

{
  x = 10;
  y = x + 2.5;
}
`,
  semantic: `int x;
float y;

{
  x = 10;
  y = x + 2.5;
  z = 3;      // error: z undeclared
  int x;      // ok (new scope), shadows outer x in this subset
  int x;      // error: redeclaration in same scope
  void bad;   // error: void variable
}
`,
  syntax: `int x;
float y;

{
  x = 10;
  y = x @ 2.5;  // error: invalid character '@'
  int a
  a = 5;        // error: missing ';'
}
`
};

// DOM Elements
const editor = document.getElementById('editorTextarea');
const lineNumbers = document.getElementById('lineNumbers');
const btnCompile = document.getElementById('btnCompile');
const statusDot = document.getElementById('statusDot');
const statusText = document.getElementById('statusText');
const terminalOutput = document.getElementById('terminalOutput');

// Template buttons
const btnPerfect = document.getElementById('btnTemplatePerfect');
const btnSemantic = document.getElementById('btnTemplateSemantic');
const btnSyntax = document.getElementById('btnTemplateSyntax');

// Set perfect template as default
editor.value = TEMPLATES.perfect;

// Sync line numbering
function updateLineNumbers() {
  const text = editor.value;
  const lines = text.split('\n');
  const count = lines.length;
  
  let gutterHTML = '';
  for (let i = 1; i <= count; i++) {
    gutterHTML += `${i}\n`;
  }
  lineNumbers.innerHTML = gutterHTML;
}

// Sync scrolling between textarea and line gutter
editor.addEventListener('scroll', () => {
  lineNumbers.scrollTop = editor.scrollTop;
});

editor.addEventListener('input', () => {
  updateLineNumbers();
});

// Initial load
updateLineNumbers();

// Template Selection Event Listeners
function selectTemplate(btn, code) {
  // Reset active classes
  document.querySelectorAll('.btn-template').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  
  // Set value and trigger sync
  editor.value = code;
  updateLineNumbers();
  
  // Set compiler back to idle
  updateStatus('idle', 'Compiler Idle');
  terminalOutput.innerHTML = `<div class="system-msg">C compiler ready. Template loaded successfully. Click 'Compile Code' to analyze.</div>`;
}

btnPerfect.addEventListener('click', () => selectTemplate(btnPerfect, TEMPLATES.perfect));
btnSemantic.addEventListener('click', () => selectTemplate(btnSemantic, TEMPLATES.semantic));
btnSyntax.addEventListener('click', () => selectTemplate(btnSyntax, TEMPLATES.syntax));

function updateStatus(state, msg) {
  statusDot.className = 'status-dot';
  statusDot.classList.add(`status-${state}`);
  statusText.textContent = msg;
}

/* ==========================================
   BROWSER-BASED C-SUBSET COMPILER ENGINE
   ========================================== */

const TYPE_INT = 'int';
const TYPE_FLOAT = 'float';
const TYPE_CHAR = 'char';
const TYPE_VOID = 'void';
const TYPE_ERROR = '<error>';

const KEYWORDS = {
  'int': 'KW_INT',
  'float': 'KW_FLOAT',
  'char': 'KW_CHAR',
  'void': 'KW_VOID',
  'if': 'KW_IF',
  'else': 'KW_ELSE',
  'while': 'KW_WHILE',
  'return': 'KW_RETURN'
};

const OPERATORS = [
  { str: '==', type: 'EQ' },
  { str: '!=', type: 'NEQ' },
  { str: '<=', type: 'LE' },
  { str: '>=', type: 'GE' },
  { str: '&&', type: 'AND' },
  { str: '||', type: 'OR' },
  { str: '=', type: 'ASSIGN' },
  { str: '+', type: 'PLUS' },
  { str: '-', type: 'MINUS' },
  { str: '*', type: 'MUL' },
  { str: '/', type: 'DIV' },
  { str: '<', type: 'LT' },
  { str: '>', type: 'GT' },
  { str: '(', type: 'LPAREN' },
  { str: ')', type: 'RPAREN' },
  { str: '{', type: 'LBRACE' },
  { str: '}', type: 'RBRACE' },
  { str: ';', type: 'SEMICOLON' }
];

// 1. SCANNER / LEXICAL ANALYZER
function tokenize(source) {
  let tokens = [];
  let errors = [];
  let i = 0;
  let line = 1;
  let col = 1;

  while (i < source.length) {
    let char = source[i];

    // Handle newlines
    if (char === '\n') {
      line++;
      col = 1;
      i++;
      continue;
    }

    // Handle standard spacing
    if (/\s/.test(char)) {
      col++;
      i++;
      continue;
    }

    // Handle single-line comments
    if (source.startsWith('//', i)) {
      let startIdx = i;
      while (i < source.length && source[i] !== '\n') {
        i++;
      }
      col += (i - startIdx);
      continue;
    }

    // Handle multi-line comments
    if (source.startsWith('/*', i)) {
      let startIdx = i;
      let startLine = line;
      let startCol = col;
      i += 2;
      col += 2;
      let closed = false;
      while (i < source.length) {
        if (source.startsWith('*/', i)) {
          i += 2;
          col += 2;
          closed = true;
          break;
        }
        if (source[i] === '\n') {
          line++;
          col = 1;
        } else {
          col++;
        }
        i++;
      }
      if (!closed) {
        errors.push({
          kind: 'lex',
          line: startLine,
          col: startCol,
          message: 'unterminated block comment',
          explanation: 'Open block comment /* was not closed with */.\nFix: close the comment.'
        });
      }
      continue;
    }

    // Match multi-character operators first
    let matchedOp = false;
    for (let op of OPERATORS) {
      if (source.startsWith(op.str, i)) {
        tokens.push({
          type: op.type,
          value: op.str,
          line: line,
          col: col
        });
        i += op.str.length;
        col += op.str.length;
        matchedOp = true;
        break;
      }
    }
    if (matchedOp) continue;

    // Match character literals
    if (char === "'") {
      let startCol = col;
      let match = source.substring(i).match(/^'([^\\']|\\.)'/);
      if (match) {
        tokens.push({
          type: 'CHAR_LIT',
          value: match[0],
          line: line,
          col: startCol
        });
        i += match[0].length;
        col += match[0].length;
        continue;
      } else {
        errors.push({
          kind: 'lex',
          line: line,
          col: col,
          message: "invalid character literal",
          explanation: "Character literals must be enclosed in single quotes and contain exactly one character or an escape sequence."
        });
        i++;
        col++;
        continue;
      }
    }

    // Match floats
    let floatMatch = source.substring(i).match(/^([0-9]+\.[0-9]*|[0-9]*\.[0-9]+)/);
    if (floatMatch) {
      let startCol = col;
      tokens.push({
        type: 'FLOAT_LIT',
        value: floatMatch[0],
        line: line,
        col: startCol
      });
      i += floatMatch[0].length;
      col += floatMatch[0].length;
      continue;
    }

    // Match integers
    let intMatch = source.substring(i).match(/^[0-9]+/);
    if (intMatch) {
      let startCol = col;
      tokens.push({
        type: 'INT_LIT',
        value: intMatch[0],
        line: line,
        col: startCol
      });
      i += intMatch[0].length;
      col += intMatch[0].length;
      continue;
    }

    // Match identifiers and keywords
    let identMatch = source.substring(i).match(/^[A-Za-z_][A-Za-z0-9_]*/);
    if (identMatch) {
      let startCol = col;
      let val = identMatch[0];
      let type = KEYWORDS[val] || 'IDENT';
      tokens.push({
        type: type,
        value: val,
        line: line,
        col: startCol
      });
      i += val.length;
      col += val.length;
      continue;
    }

    // Invalid character
    errors.push({
      kind: 'lex',
      line: line,
      col: col,
      message: `invalid character '${char}'`,
      explanation: "The lexer found a character that isn’t part of this C subset.\nFix: remove it, replace it with a valid operator, or extend the lexer rules."
    });
    i++;
    col++;
  }

  return { tokens, errors };
}

// 2. PARSER & SEMANTIC ANALYZER
function parseAndAnalyze(tokens, initialErrors) {
  let errors = [...initialErrors];
  let tokenIndex = 0;
  let scopes = [{}]; // Symbol table hierarchy

  function peek() {
    return tokens[tokenIndex] || null;
  }

  function consume(expectedType = null, syntaxMsg = "") {
    let tok = peek();
    if (!tok) {
      if (expectedType) {
        logSyntaxError(`expected token '${expectedType}' but reached end of file`, tokens[tokens.length - 1] || { line: 1, col: 1 });
      }
      return null;
    }
    if (expectedType && tok.type !== expectedType) {
      logSyntaxError(syntaxMsg || `expected '${expectedType}' but found '${tok.value}'`, tok);
      return null;
    }
    tokenIndex++;
    return tok;
  }

  // --- Semantic Environment Helpers ---
  function enterScope() {
    scopes.push({});
  }

  function leaveScope() {
    if (scopes.length > 1) {
      scopes.pop();
    }
  }

  function declareVar(name, type, token) {
    if (type === TYPE_VOID) {
      logSemanticError(token, `cannot declare variable '${name}' as void`,
        "In C, `void` means 'no value'. Variables cannot have type `void`.\nFix: use `int`, `float`, or `char` (or change the design).");
      return false;
    }

    let currentScope = scopes[scopes.length - 1];
    if (currentScope.hasOwnProperty(name)) {
      logSemanticError(token, `redeclaration of '${name}'`,
        "This name is already declared in the same scope.\nFix: rename one of them or remove the duplicate declaration.");
      return false;
    }

    currentScope[name] = type;
    return true;
  }

  function lookupVar(name, token) {
    for (let i = scopes.length - 1; i >= 0; i--) {
      if (scopes[i].hasOwnProperty(name)) {
        return scopes[i][name];
      }
    }
    logSemanticError(token, `use of undeclared identifier '${name}'`,
      "You are using a variable name that has not been declared yet.\nFix: declare it first (e.g. `int x;`) in an enclosing scope, or check for typos.");
    return TYPE_ERROR;
  }

  function typeIsNumeric(t) {
    return t === TYPE_INT || t === TYPE_FLOAT || t === TYPE_CHAR;
  }

  function typePromote(a, b) {
    if (a === TYPE_ERROR || b === TYPE_ERROR) return TYPE_ERROR;
    if (a === TYPE_FLOAT || b === TYPE_FLOAT) return TYPE_FLOAT;
    if (a === TYPE_INT || b === TYPE_INT) return TYPE_INT;
    return TYPE_CHAR;
  }

  function typeCanAssign(lhs, rhs) {
    if (lhs === TYPE_ERROR || rhs === TYPE_ERROR) return true; // avoid cascade errors
    if (lhs === rhs) return true;
    return typeIsNumeric(lhs) && typeIsNumeric(rhs);
  }

  // --- Logging Helpers ---
  function logSyntaxError(msg, token) {
    errors.push({
      kind: 'syntax',
      line: token ? token.line : 1,
      col: token ? token.col : 1,
      message: msg,
      explanation: "The parser got confused here (a token appeared where the grammar doesn’t allow it).\nCommon fixes: add a missing `;`, add a missing `)`, or check `{}` braces around blocks."
    });
  }

  function logSemanticError(token, msg, explanation) {
    errors.push({
      kind: 'semantic',
      line: token.line,
      col: token.col,
      message: msg,
      explanation: explanation
    });
  }

  // --- Parse Expressions ---
  function getPrecedence(type) {
    switch (type) {
      case 'OR': return 1;
      case 'AND': return 2;
      case 'EQ': case 'NEQ': return 3;
      case 'LT': case 'GT': case 'LE': case 'GE': return 4;
      case 'PLUS': case 'MINUS': return 5;
      case 'MUL': case 'DIV': return 6;
      default: return -1;
    }
  }

  function parsePrimary() {
    let tok = peek();
    if (!tok) {
      logSyntaxError("unexpected end of expression", null);
      return { type: TYPE_ERROR, isLValue: false, token: null };
    }

    if (tok.type === 'INT_LIT') {
      consume();
      return { type: TYPE_INT, isLValue: false, token: tok };
    }
    if (tok.type === 'FLOAT_LIT') {
      consume();
      return { type: TYPE_FLOAT, isLValue: false, token: tok };
    }
    if (tok.type === 'CHAR_LIT') {
      consume();
      return { type: TYPE_CHAR, isLValue: false, token: tok };
    }
    if (tok.type === 'IDENT') {
      consume();
      let varType = lookupVar(tok.value, tok);
      return { type: varType, isLValue: true, name: tok.value, token: tok };
    }
    if (tok.type === 'LPAREN') {
      consume();
      let expr = parseExpression();
      consume('RPAREN', "missing closing ')'");
      return expr;
    }

    logSyntaxError(`unexpected token '${tok.value}'`, tok);
    consume();
    return { type: TYPE_ERROR, isLValue: false, token: tok };
  }

  function parseExpression(precedence = 0) {
    let left = parsePrimary();
    if (!left) return { type: TYPE_ERROR, isLValue: false, token: null };

    while (true) {
      let tok = peek();
      if (!tok) break;

      // Handle assignment
      if (tok.type === 'ASSIGN') {
        if (precedence > 0) break; // lower precedence
        consume();
        let right = parseExpression(0);
        left = checkAssignment(left, right, tok);
        continue;
      }

      let opPrec = getPrecedence(tok.type);
      if (opPrec < precedence) break;

      consume(); // consume operator
      let right = parseExpression(opPrec + 1);
      left = checkBinaryOp(tok.value, left, right, tok);
    }
    return left;
  }

  function checkAssignment(left, right, tok) {
    if (left.type === TYPE_ERROR || right.type === TYPE_ERROR) {
      return { type: TYPE_ERROR, isLValue: false, token: tok };
    }
    if (!left.isLValue) {
      logSemanticError(left.token || tok, "lvalue required as left operand of assignment", "You can only assign values to variables, not constants or expressions.");
      return { type: TYPE_ERROR, isLValue: false, token: tok };
    }
    if (!typeCanAssign(left.type, right.type)) {
      logSemanticError(tok, `cannot assign ${right.type} to '${left.name}' of type ${left.type}`,
        "The type of the expression on the right doesn’t fit the variable on the left.\nFix: change the variable type, or cast/convert the right-hand side.");
      return { type: TYPE_ERROR, isLValue: false, token: tok };
    }
    return { type: left.type, isLValue: true, name: left.name, token: left.token };
  }

  function checkBinaryOp(op, left, right, tok) {
    if (left.type === TYPE_ERROR || right.type === TYPE_ERROR) {
      return { type: TYPE_ERROR, isLValue: false, token: tok };
    }

    const isRelational = ['==', '!=', '<', '>', '<=', '>=', '&&', '||'].includes(op);

    if (!typeIsNumeric(left.type) || !typeIsNumeric(right.type)) {
      const errType = isRelational ? 'relational' : 'binary';
      const expl = isRelational ?
        "Relational operators compare numeric values.\nFix: compare compatible numeric expressions." :
        "This operator only works on numeric types (`int`, `float`, `char`).\nFix: convert operands to numbers.";
      
      logSemanticError(tok, `invalid operands to ${errType} operator '${op}' (${left.type} and ${right.type})`, expl);
      return { type: TYPE_ERROR, isLValue: false, token: tok };
    }

    return {
      type: isRelational ? TYPE_INT : typePromote(left.type, right.type),
      isLValue: false,
      token: tok
    };
  }

  // --- Parse Statements ---
  function getVarTypeFromKeyword(type) {
    if (type === 'KW_INT') return TYPE_INT;
    if (type === 'KW_FLOAT') return TYPE_FLOAT;
    if (type === 'KW_CHAR') return TYPE_CHAR;
    if (type === 'KW_VOID') return TYPE_VOID;
    return TYPE_ERROR;
  }

  function parseStatement() {
    let tok = peek();
    if (!tok) return;

    // Scope Block: { stmt_list }
    if (tok.type === 'LBRACE') {
      consume();
      enterScope();
      while (peek() && peek().type !== 'RBRACE') {
        parseStatement();
      }
      consume('RBRACE', "missing closing '}' for scope block");
      leaveScope();
      return;
    }

    // Declarations: type ident; or type ident = expr;
    if (['KW_INT', 'KW_FLOAT', 'KW_CHAR', 'KW_VOID'].includes(tok.type)) {
      let typeTok = consume();
      let type = getVarTypeFromKeyword(typeTok.type);

      let identTok = peek();
      if (!identTok || identTok.type !== 'IDENT') {
        logSyntaxError("expected identifier after type specifier", typeTok);
        synchronize();
        return;
      }
      consume(); // consume ident

      let name = identTok.value;
      let declaredOk = declareVar(name, type, identTok);

      let next = peek();
      if (next && next.type === 'ASSIGN') {
        let assignTok = consume(); // '='
        let expr = parseExpression();
        if (declaredOk && expr) {
          checkAssignment({ type: type, name: name, isLValue: true, token: identTok }, expr, assignTok);
        }
      }

      consume('SEMICOLON', "missing ';' at end of declaration");
      return;
    }

    // Empty statement: ;
    if (tok.type === 'SEMICOLON') {
      consume();
      return;
    }

    // While loop: while (expr) stmt
    if (tok.type === 'KW_WHILE') {
      consume();
      consume('LPAREN', "expected '(' after while");
      parseExpression();
      consume('RPAREN', "expected ')' after while condition");
      parseStatement();
      return;
    }

    // If loop: if (expr) stmt [else stmt]
    if (tok.type === 'KW_IF') {
      consume();
      consume('LPAREN', "expected '(' after if");
      parseExpression();
      consume('RPAREN', "expected ')' after if condition");
      parseStatement();
      
      let next = peek();
      if (next && next.type === 'KW_ELSE') {
        consume();
        parseStatement();
      }
      return;
    }

    // Return statement: return expr;
    if (tok.type === 'KW_RETURN') {
      consume();
      parseExpression();
      consume('SEMICOLON', "missing ';' after return statement");
      return;
    }

    // Default: Expression statement
    parseExpression();
    consume('SEMICOLON', "missing ';' at end of expression");
  }

  // Panic-mode syntax recovery sync point
  function synchronize() {
    let tok = peek();
    if (!tok) return;
    consume(); // consume bad token
    while (peek()) {
      let t = peek();
      if (t.type === 'SEMICOLON') {
        consume();
        return;
      }
      if (['KW_INT', 'KW_FLOAT', 'KW_CHAR', 'KW_VOID', 'KW_IF', 'KW_WHILE', 'LBRACE', 'RBRACE'].includes(t.type)) {
        return;
      }
      consume();
    }
  }

  // Parse all statements in the program
  while (peek()) {
    try {
      parseStatement();
    } catch (e) {
      logSyntaxError("fatal compiler parser crash", peek());
      synchronize();
    }
  }

  return errors;
}

// 3. CODE ERROR GRAPHICS GENERATOR (Matches C executable output format)
function compileAndRender() {
  updateStatus('compiling', 'Compiling...');
  btnCompile.classList.add('compiling');
  
  setTimeout(() => {
    const code = editor.value;
    const sourceLines = code.split('\n');
    
    // 1. Lexical Analysis
    const { tokens, errors: lexErrors } = tokenize(code);
    
    // 2. Syntax & Semantic Analysis
    const allErrors = parseAndAnalyze(tokens, lexErrors);
    
    // Render Results
    if (allErrors.length > 0) {
      updateStatus('error', `Failed (${allErrors.length} issue${allErrors.length > 1 ? 's' : ''})`);
      
      let outputHTML = `<div class="terminal-error-header">=== Analysis Report ===</div>`;
      outputHTML += `Found ${allErrors.length} issue(s)\n\n`;
      
      allErrors.forEach((e, idx) => {
        const lineText = sourceLines[e.line - 1] || "";
        
        // Build caret pointer line
        let colPointer = "";
        for (let s = 1; s < e.col; s++) {
          colPointer += " ";
        }
        colPointer += "^";

        // Help explanation indentation formatting
        const explText = e.explanation || "";
        const explLines = explText.split('\n');
        let formattedHelp = `     = help: ${explLines[0]}`;
        for (let l = 1; l < explLines.length; l++) {
          formattedHelp += `\n             ${explLines[l]}`;
        }

        // Color highlighted outputs for premium terminal feel
        outputHTML += `[${idx + 1}] <span class="terminal-error-header">${e.kind} error:</span> ${e.message}\n`;
        outputHTML += ` --> input.c:${e.line}:${e.col}\n`;
        outputHTML += `<span class="terminal-error-line">${String(e.line).padStart(4, ' ')} | ${lineText}</span>\n`;
        outputHTML += `     | <span class="terminal-error-pointer">${colPointer}</span>\n`;
        outputHTML += `<span class="terminal-error-help">${formattedHelp}</span>\n\n`;
      });
      
      outputHTML += `<span class="terminal-error-header">Result: NOT OK (${allErrors.length} issue(s))</span>`;
      terminalOutput.innerHTML = outputHTML;
      
    } else {
      updateStatus('success', 'Compile Success');
      terminalOutput.innerHTML = `<span class="terminal-success">=== Analysis Report ===</span>\nFound 0 issue(s)\n\nResult: <span class="terminal-success">OK (no errors found in supported subset)</span>`;
    }
    
    btnCompile.classList.remove('compiling');
  }, 450); // Minor artificial delay to show compiler work micro-animation
}

btnCompile.addEventListener('click', compileAndRender);
