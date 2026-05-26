%{
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#include "semantic.h"

int yylex(void);
extern int yylineno;
extern int yycolumn;
void yyerror(const char* msg);

#define SRC_FROM(LOC) ((SrcLoc){ .line = (LOC).first_line, .col = (LOC).first_column })
%}

%define parse.error verbose
%locations
%code requires {
#include "semantic.h"
}

%union {
  int ival;
  double fval;
  char* sval;
  TypeTag type;
}

%token <sval> IDENT
%token <ival> INT_LIT
%token <fval> FLOAT_LIT
%token <ival> CHAR_LIT

%token KW_INT KW_FLOAT KW_CHAR KW_VOID
%token KW_IF KW_ELSE KW_WHILE KW_RETURN

%token EQ NEQ LE GE AND OR

%type <type> type_spec expr assignment_expr logical_or_expr logical_and_expr equality_expr relational_expr additive_expr multiplicative_expr primary

%left OR
%left AND
%left EQ NEQ
%left '<' '>' LE GE
%left '+' '-'
%left '*' '/'

%%

program
  : external_list
  ;

external_list
  :
  | external_list external
  ;

external
  : stmt
  ;

stmt
  : decl_stmt
  | expr_stmt
  | if_stmt
  | while_stmt
  | block
  ;

block
  : '{' { sem_enter_scope(); } stmt_list '}' { sem_leave_scope(); }
  ;

stmt_list
  :
  | stmt_list stmt
  ;

decl_stmt
  : type_spec IDENT ';'
    {
      sem_declare_var($2, $1, SRC_FROM(@2));
      free($2);
    }
  | type_spec IDENT '=' expr ';'
    {
      bool ok = sem_declare_var($2, $1, SRC_FROM(@2));
      if (ok) sem_check_assignment($2, $4, SRC_FROM(@3));
      free($2);
    }
  ;

expr_stmt
  : ';'
  | expr ';'
  ;

if_stmt
  : KW_IF '(' expr ')' stmt
    {
      (void)$3;
    }
  | KW_IF '(' expr ')' stmt KW_ELSE stmt
    {
      (void)$3;
    }
  ;

while_stmt
  : KW_WHILE '(' expr ')' stmt
    {
      (void)$3;
    }
  ;

expr
  : assignment_expr { $$ = $1; }
  ;

assignment_expr
  : IDENT '=' assignment_expr
    {
      $$ = sem_check_assignment($1, $3, SRC_FROM(@2));
      free($1);
    }
  | logical_or_expr { $$ = $1; }
  ;

logical_or_expr
  : logical_or_expr OR logical_and_expr
    { $$ = sem_check_relational("||", $1, $3, SRC_FROM(@2)); }
  | logical_and_expr { $$ = $1; }
  ;

logical_and_expr
  : logical_and_expr AND equality_expr
    { $$ = sem_check_relational("&&", $1, $3, SRC_FROM(@2)); }
  | equality_expr { $$ = $1; }
  ;

equality_expr
  : equality_expr EQ relational_expr
    { $$ = sem_check_relational("==", $1, $3, SRC_FROM(@2)); }
  | equality_expr NEQ relational_expr
    { $$ = sem_check_relational("!=", $1, $3, SRC_FROM(@2)); }
  | relational_expr { $$ = $1; }
  ;

relational_expr
  : relational_expr '<' additive_expr
    { $$ = sem_check_relational("<", $1, $3, SRC_FROM(@2)); }
  | relational_expr '>' additive_expr
    { $$ = sem_check_relational(">", $1, $3, SRC_FROM(@2)); }
  | relational_expr LE additive_expr
    { $$ = sem_check_relational("<=", $1, $3, SRC_FROM(@2)); }
  | relational_expr GE additive_expr
    { $$ = sem_check_relational(">=", $1, $3, SRC_FROM(@2)); }
  | additive_expr { $$ = $1; }
  ;

additive_expr
  : additive_expr '+' multiplicative_expr
    { $$ = sem_check_binary_numeric("+", $1, $3, SRC_FROM(@2)); }
  | additive_expr '-' multiplicative_expr
    { $$ = sem_check_binary_numeric("-", $1, $3, SRC_FROM(@2)); }
  | multiplicative_expr { $$ = $1; }
  ;

multiplicative_expr
  : multiplicative_expr '*' primary
    { $$ = sem_check_binary_numeric("*", $1, $3, SRC_FROM(@2)); }
  | multiplicative_expr '/' primary
    { $$ = sem_check_binary_numeric("/", $1, $3, SRC_FROM(@2)); }
  | primary { $$ = $1; }
  ;

primary
  : '(' expr ')' { $$ = $2; }
  | IDENT
    {
      $$ = sem_lookup_var($1, SRC_FROM(@1));
      free($1);
    }
  | INT_LIT { $$ = TYPE_INT; }
  | FLOAT_LIT { $$ = TYPE_FLOAT; }
  | CHAR_LIT { $$ = TYPE_CHAR; }
  ;

type_spec
  : KW_INT { $$ = TYPE_INT; }
  | KW_FLOAT { $$ = TYPE_FLOAT; }
  | KW_CHAR { $$ = TYPE_CHAR; }
  | KW_VOID { $$ = TYPE_VOID; }
  ;

%%

void yyerror(const char* msg) {
  SrcLoc s = (SrcLoc){ .line = yylineno, .col = yycolumn };
  err_add(ERR_SYNTAX, s, msg,
          "The parser got confused here (a token appeared where the grammar doesn’t allow it).\n"
          "Common fixes: add a missing `;`, add a missing `)`, or check `{}` braces around blocks.");
}

