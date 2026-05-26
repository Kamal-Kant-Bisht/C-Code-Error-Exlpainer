#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#include "semantic.h"

int yyparse(void);

typedef struct yy_buffer_state* YY_BUFFER_STATE;
extern YY_BUFFER_STATE yy_create_buffer(FILE* file, int size);
extern void yy_switch_to_buffer(YY_BUFFER_STATE new_buffer);
extern void yy_delete_buffer(YY_BUFFER_STATE b);

static const char* kind_name(ErrKind k) {
  switch (k) {
    case ERR_LEX:
      return "lex";
    case ERR_SYNTAX:
      return "syntax";
    case ERR_SEMANTIC:
      return "semantic";
    default:
      return "error";
  }
}

typedef struct SourceView {
  char** lines;
  size_t count;
} SourceView;

static char* xstrdup_local(const char* s) {
  size_t n = strlen(s) + 1;
  char* p = (char*)malloc(n);
  if (!p) return NULL;
  memcpy(p, s, n);
  return p;
}

static void source_free(SourceView* sv) {
  if (!sv) return;
  for (size_t i = 0; i < sv->count; i++) free(sv->lines[i]);
  free(sv->lines);
  sv->lines = NULL;
  sv->count = 0;
}

static SourceView source_load(const char* path) {
  SourceView sv = {0};
  if (!path) return sv;
  FILE* f = fopen(path, "rb");
  if (!f) return sv;

  size_t cap = 0;
  char buf[4096];
  while (fgets(buf, (int)sizeof(buf), f)) {
    size_t len = strlen(buf);
    while (len > 0 && (buf[len - 1] == '\n' || buf[len - 1] == '\r')) buf[--len] = '\0';
    if (sv.count + 1 > cap) {
      size_t new_cap = (cap == 0) ? 64 : cap * 2;
      char** p = (char**)realloc(sv.lines, new_cap * sizeof(char*));
      if (!p) break;
      sv.lines = p;
      cap = new_cap;
    }
    sv.lines[sv.count++] = xstrdup_local(buf);
  }
  fclose(f);
  return sv;
}

static void print_pointer_line(int col) {
  if (col < 1) col = 1;
  fprintf(stderr, "     | ");
  for (int i = 1; i < col; i++) fputc(' ', stderr);
  fprintf(stderr, "^\n");
}

static void print_explanation_block(const char* text) {
  if (!text || !text[0]) return;
  fprintf(stderr, "     = help: ");
  for (const char* p = text; *p; p++) {
    if (*p == '\n') fprintf(stderr, "\n             ");
    else fputc(*p, stderr);
  }
  fputc('\n', stderr);
}

static void print_errors(const char* path, const SourceView* sv) {
  fprintf(stderr, "\n=== Analysis Report ===\n");
  fprintf(stderr, "Found %zu issue(s)\n\n", err_count());

  for (size_t i = 0; i < err_count(); i++) {
    const ErrorItem* e = err_get(i);
    if (!e) continue;
    fprintf(stderr, "[%zu] %s error: %s\n", i + 1, kind_name(e->kind), e->message);
    fprintf(stderr, " --> %s:%d:%d\n", path ? path : "<stdin>", e->loc.line, e->loc.col);
    if (sv && e->loc.line >= 1 && (size_t)e->loc.line <= sv->count) {
      const char* line = sv->lines[e->loc.line - 1] ? sv->lines[e->loc.line - 1] : "";
      fprintf(stderr, "%4d | %s\n", e->loc.line, line);
      print_pointer_line(e->loc.col);
    }
    print_explanation_block(e->explanation);
    fputc('\n', stderr);
  }
}

int main(int argc, char** argv) {
  err_init();
  sem_init();

  FILE* in = stdin;
  const char* input_path = NULL;
  if (argc >= 2) {
    input_path = argv[1];
    in = fopen(input_path, "rb");
    if (!in) {
      fprintf(stderr, "failed to open '%s'\n", input_path);
      sem_free();
      err_free();
      return 2;
    }
  }

  YY_BUFFER_STATE buf = yy_create_buffer(in, 1 << 16);
  yy_switch_to_buffer(buf);

  int parse_rc = yyparse();

  yy_delete_buffer(buf);
  if (in != stdin) fclose(in);

  SourceView sv = source_load(input_path);

  if (err_count() > 0 || parse_rc != 0) {
    print_errors(input_path, &sv);
    fprintf(stderr, "Result: NOT OK (%zu issue(s))\n", err_count());
    source_free(&sv);
    sem_free();
    err_free();
    return 1;
  }

  printf("Result: OK (no errors found in supported subset)\n");
  source_free(&sv);
  sem_free();
  err_free();
  return 0;
}

