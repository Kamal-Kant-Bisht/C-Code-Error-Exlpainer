CC := gcc
FLEX := flex
BISON := bison

TARGET := c_explain.exe

SRC_C := main.c semantic.c
GEN_C := lex.yy.c parser.tab.c
GEN_H := parser.tab.h

CFLAGS := -std=c11 -O2 -Wall -Wextra -Wno-unused-function

all: $(TARGET)

$(TARGET): $(SRC_C) $(GEN_C) $(GEN_H)
	$(CC) $(CFLAGS) -o $@ $(SRC_C) $(GEN_C)

parser.tab.c parser.tab.h: parser.y semantic.h
	$(BISON) -d -Wcounterexamples -o parser.tab.c parser.y

lex.yy.c: lexer.l parser.tab.h
	$(FLEX) -o lex.yy.c lexer.l

clean:
	rm -f $(TARGET) lex.yy.c parser.tab.c parser.tab.h

.PHONY: all clean

