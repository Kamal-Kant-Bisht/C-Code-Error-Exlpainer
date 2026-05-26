%option noyywrap
%option yylineno

%{
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#include "parser.tab.h"
#include "semantic.h"

int yycolumn = 1;

static SrcLoc here(void) { return (SrcLoc){ .line = yylineno, .col = yycolumn }; }

#define YY_USER_ACTION                                                     \
  yylloc.first_line = yylineno;                                            \
  yylloc.first_column = yycolumn;                                          \
  yycolumn += (int)yyleng;                                                 \
  yylloc.last_line = yylineno;                                             \
  yylloc.last_column = yycolumn - 1;

static char* xstrdup(const char* s) {
  size_t n = strlen(s) + 1;
  char* p = (char*)malloc(n);
  if (!p) return NULL;
  memcpy(p, s, n);
  return p;
}
%}

WS              [ \t\r]+
ID              [A-Za-z_][A-Za-z0-9_]*
INT             [0-9]+
FLOAT           ([0-9]+"."[0-9]*|[0-9]*"."[0-9]+)
CHAR            \'([^\\\']|\\[nrt0\\\'\"])\'

%%

\n              { yycolumn = 1; }
{WS}            {  }

"//".*          {  }
"/*"([^*]|\*+[^*/])*\*+"/"    {  }

"int"           { return KW_INT; }
"float"         { return KW_FLOAT; }
"char"          { return KW_CHAR; }
"void"          { return KW_VOID; }
"if"            { return KW_IF; }
"else"          { return KW_ELSE; }
"while"         { return KW_WHILE; }
"return"        { return KW_RETURN; }

"=="            { return EQ; }
"!="            { return NEQ; }
"<="            { return LE; }
">="            { return GE; }
"&&"            { return AND; }
"||"            { return OR; }

{FLOAT}         { yylval.fval = strtod(yytext, NULL); return FLOAT_LIT; }
{INT}           { yylval.ival = (int)strtol(yytext, NULL, 10); return INT_LIT; }
{CHAR}          {
                  char c = 0;
                  if (yytext[1] == '\\') {
                    switch (yytext[2]) {
                      case 'n': c = '\n'; break;
                      case 'r': c = '\r'; break;
                      case 't': c = '\t'; break;
                      case '0': c = '\0'; break;
                      case '\\': c = '\\'; break;
                      case '\'': c = '\''; break;
                      case '\"': c = '\"'; break;
                      default: c = yytext[2]; break;
                    }
                  } else {
                    c = yytext[1];
                  }
                  yylval.ival = (unsigned char)c;
                  return CHAR_LIT;
                }

{ID}            { yylval.sval = xstrdup(yytext); return IDENT; }

[{}();=+\-*/<>] { return yytext[0]; }

.               {
                  SrcLoc s = here();
                  char msg[128];
                  snprintf(msg, sizeof msg, "invalid character '%s'", yytext);
                  err_add(ERR_LEX, s, msg,
                          "The lexer found a character that isn’t part of this C subset.\n"
                          "Fix: remove it, replace it with a valid operator, or extend the lexer rules.");
                }

%%

