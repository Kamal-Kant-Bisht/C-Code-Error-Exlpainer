#include "semantic.h"

#include <stdarg.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

static char* xstrdup(const char* s) {
  if (!s) return NULL;
  size_t n = strlen(s) + 1;
  char* p = (char*)malloc(n);
  if (!p) return NULL;
  memcpy(p, s, n);
  return p;
}

static char* xvsnprintf_dup(const char* fmt, va_list ap) {
  va_list ap2;
  va_copy(ap2, ap);
  int needed = vsnprintf(NULL, 0, fmt, ap2);
  va_end(ap2);
  if (needed < 0) return xstrdup("formatting error");
  char* buf = (char*)malloc((size_t)needed + 1);
  if (!buf) return xstrdup("out of memory");
  vsnprintf(buf, (size_t)needed + 1, fmt, ap);
  return buf;
}

static ErrorItem* g_errors = NULL;
static size_t g_err_len = 0;
static size_t g_err_cap = 0;

void err_init(void) {
  g_errors = NULL;
  g_err_len = 0;
  g_err_cap = 0;
}

void err_free(void) {
  for (size_t i = 0; i < g_err_len; i++) {
    free(g_errors[i].message);
    free(g_errors[i].explanation);
  }
  free(g_errors);
  g_errors = NULL;
  g_err_len = 0;
  g_err_cap = 0;
}

size_t err_count(void) { return g_err_len; }
const ErrorItem* err_get(size_t i) { return (i < g_err_len) ? &g_errors[i] : NULL; }

static void err_reserve_one(void) {
  if (g_err_len + 1 <= g_err_cap) return;
  size_t new_cap = (g_err_cap == 0) ? 16 : (g_err_cap * 2);
  ErrorItem* p = (ErrorItem*)realloc(g_errors, new_cap * sizeof(ErrorItem));
  if (!p) return;
  g_errors = p;
  g_err_cap = new_cap;
}

void err_add(ErrKind kind, SrcLoc loc, const char* message, const char* explanation) {
  err_reserve_one();
  if (g_err_len + 1 > g_err_cap) return;
  g_errors[g_err_len++] = (ErrorItem){
      .kind = kind,
      .loc = loc,
      .message = xstrdup(message ? message : ""),
      .explanation = xstrdup(explanation ? explanation : ""),
  };
}

void err_addf(ErrKind kind, SrcLoc loc, const char* explanation, const char* fmt, ...) {
  va_list ap;
  va_start(ap, fmt);
  char* msg = xvsnprintf_dup(fmt, ap);
  va_end(ap);
  err_add(kind, loc, msg, explanation);
  free(msg);
}

const char* type_name(TypeTag t) {
  switch (t) {
    case TYPE_INT:
      return "int";
    case TYPE_FLOAT:
      return "float";
    case TYPE_CHAR:
      return "char";
    case TYPE_VOID:
      return "void";
    case TYPE_ERROR:
    default:
      return "<error>";
  }
}

bool type_is_numeric(TypeTag t) { return t == TYPE_INT || t == TYPE_FLOAT || t == TYPE_CHAR; }

TypeTag type_promote_numeric(TypeTag a, TypeTag b) {
  if (a == TYPE_ERROR || b == TYPE_ERROR) return TYPE_ERROR;
  if (a == TYPE_FLOAT || b == TYPE_FLOAT) return TYPE_FLOAT;
  if (a == TYPE_INT || b == TYPE_INT) return TYPE_INT;
  return TYPE_CHAR;
}

bool type_can_assign(TypeTag lhs, TypeTag rhs) {
  if (lhs == TYPE_ERROR || rhs == TYPE_ERROR) return true; // avoid cascades
  if (lhs == rhs) return true;
  if (!type_is_numeric(lhs) || !type_is_numeric(rhs)) return false;
  return true;
}

typedef struct Sym {
  char* name;
  TypeTag type;
  int depth;
} Sym;

static Sym* g_syms = NULL;
static size_t g_sym_len = 0;
static size_t g_sym_cap = 0;
static int g_depth = 0;

void sem_init(void) {
  g_syms = NULL;
  g_sym_len = 0;
  g_sym_cap = 0;
  g_depth = 0;
}

void sem_free(void) {
  for (size_t i = 0; i < g_sym_len; i++) free(g_syms[i].name);
  free(g_syms);
  g_syms = NULL;
  g_sym_len = 0;
  g_sym_cap = 0;
  g_depth = 0;
}

static void sym_reserve_one(void) {
  if (g_sym_len + 1 <= g_sym_cap) return;
  size_t new_cap = (g_sym_cap == 0) ? 64 : (g_sym_cap * 2);
  Sym* p = (Sym*)realloc(g_syms, new_cap * sizeof(Sym));
  if (!p) return;
  g_syms = p;
  g_sym_cap = new_cap;
}

void sem_enter_scope(void) { g_depth++; }

void sem_leave_scope(void) {
  if (g_depth <= 0) return;
  while (g_sym_len > 0 && g_syms[g_sym_len - 1].depth == g_depth) {
    free(g_syms[g_sym_len - 1].name);
    g_sym_len--;
  }
  g_depth--;
}

static Sym* sym_find_in_current_scope(const char* name) {
  for (size_t i = g_sym_len; i-- > 0;) {
    if (g_syms[i].depth != g_depth) break;
    if (strcmp(g_syms[i].name, name) == 0) return &g_syms[i];
  }
  return NULL;
}

static Sym* sym_lookup(const char* name) {
  for (size_t i = g_sym_len; i-- > 0;) {
    if (strcmp(g_syms[i].name, name) == 0) return &g_syms[i];
  }
  return NULL;
}

bool sem_declare_var(const char* name, TypeTag t, SrcLoc loc) {
  if (!name) return false;
  if (t == TYPE_VOID) {
    err_addf(ERR_SEMANTIC, loc,
             "In C, `void` means 'no value'. Variables cannot have type `void`.\n"
             "Fix: use `int`, `float`, or `char` (or change the design).",
             "cannot declare variable '%s' as void", name);
    return false;
  }
  if (sym_find_in_current_scope(name)) {
    err_addf(ERR_SEMANTIC, loc,
             "This name is already declared in the same scope.\n"
             "Fix: rename one of them or remove the duplicate declaration.",
             "redeclaration of '%s'", name);
    return false;
  }
  sym_reserve_one();
  if (g_sym_len + 1 > g_sym_cap) return false;
  g_syms[g_sym_len++] = (Sym){.name = xstrdup(name), .type = t, .depth = g_depth};
  return true;
}

TypeTag sem_lookup_var(const char* name, SrcLoc loc) {
  Sym* s = sym_lookup(name);
  if (!s) {
    err_addf(ERR_SEMANTIC, loc,
             "You are using a variable name that has not been declared yet.\n"
             "Fix: declare it first (e.g. `int x;`) in an enclosing scope, or check for typos.",
             "use of undeclared identifier '%s'", name);
    return TYPE_ERROR;
  }
  return s->type;
}

TypeTag sem_check_binary_numeric(const char* op, TypeTag a, TypeTag b, SrcLoc loc) {
  if (a == TYPE_ERROR || b == TYPE_ERROR) return TYPE_ERROR;
  if (!type_is_numeric(a) || !type_is_numeric(b)) {
    err_addf(ERR_SEMANTIC, loc,
             "This operator only works on numeric types (`int`, `float`, `char`).\n"
             "Fix: convert operands to numbers or change the operation.",
             "invalid operands to binary operator '%s' (%s and %s)", op, type_name(a), type_name(b));
    return TYPE_ERROR;
  }
  return type_promote_numeric(a, b);
}

TypeTag sem_check_relational(const char* op, TypeTag a, TypeTag b, SrcLoc loc) {
  if (a == TYPE_ERROR || b == TYPE_ERROR) return TYPE_ERROR;
  if (!type_is_numeric(a) || !type_is_numeric(b)) {
    err_addf(ERR_SEMANTIC, loc,
             "Relational operators compare numeric values.\n"
             "Fix: compare compatible numeric expressions, or implement the missing feature.",
             "invalid operands to relational operator '%s' (%s and %s)", op, type_name(a), type_name(b));
    return TYPE_ERROR;
  }
  return TYPE_INT;
}

TypeTag sem_check_assignment(const char* name, TypeTag rhs, SrcLoc loc) {
  TypeTag lhs = sem_lookup_var(name, loc);
  if (lhs == TYPE_ERROR || rhs == TYPE_ERROR) return TYPE_ERROR;
  if (!type_can_assign(lhs, rhs)) {
    err_addf(ERR_SEMANTIC, loc,
             "The type of the expression on the right doesn’t fit the variable on the left.\n"
             "Fix: change the variable type, or cast/convert the right-hand side to the correct type.",
             "cannot assign %s to '%s' of type %s", type_name(rhs), name, type_name(lhs));
    return TYPE_ERROR;
  }
  return lhs;
}

