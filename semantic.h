#pragma once

#include <stdbool.h>
#include <stddef.h>

typedef enum TypeTag {
  TYPE_INT,
  TYPE_FLOAT,
  TYPE_CHAR,
  TYPE_VOID,
  TYPE_ERROR
} TypeTag;

typedef enum ErrKind {
  ERR_LEX,
  ERR_SYNTAX,
  ERR_SEMANTIC
} ErrKind;

typedef struct SrcLoc {
  int line;
  int col;
} SrcLoc;

typedef struct ErrorItem {
  ErrKind kind;
  SrcLoc loc;
  char* message;
  char* explanation;
} ErrorItem;

void err_init(void);
void err_free(void);
size_t err_count(void);
const ErrorItem* err_get(size_t i);

void err_add(ErrKind kind, SrcLoc loc, const char* message, const char* explanation);
void err_addf(ErrKind kind, SrcLoc loc, const char* explanation, const char* fmt, ...);

const char* type_name(TypeTag t);
bool type_is_numeric(TypeTag t);
TypeTag type_promote_numeric(TypeTag a, TypeTag b);
bool type_can_assign(TypeTag lhs, TypeTag rhs);

void sem_init(void);
void sem_free(void);

void sem_enter_scope(void);
void sem_leave_scope(void);

bool sem_declare_var(const char* name, TypeTag t, SrcLoc loc);
TypeTag sem_lookup_var(const char* name, SrcLoc loc);

TypeTag sem_check_binary_numeric(const char* op, TypeTag a, TypeTag b, SrcLoc loc);
TypeTag sem_check_relational(const char* op, TypeTag a, TypeTag b, SrcLoc loc);
TypeTag sem_check_assignment(const char* name, TypeTag rhs, SrcLoc loc);

