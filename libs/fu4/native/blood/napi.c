#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#ifdef _WIN32
#include <windows.h>
#else
#include <dlfcn.h>
#endif

typedef struct napi_env__ *napi_env;
typedef struct napi_value__ *napi_value;
typedef struct napi_callback_info__ *napi_callback_info;
typedef int napi_status;
typedef napi_value (*napi_callback)(napi_env, napi_callback_info);
typedef void (*napi_finalize)(napi_env, void *, void *);

enum { NAPI_OK = 0, MOST_ARGUMENTS = 2, TABLES = 7 };

enum state { SKIPPED = 0, ENCODED, UNREADABLE, FAILED };

struct slot {
  uint8_t *bytes;
  size_t length;
  uint64_t from;
  uint64_t to;
  int32_t code;
  enum state state;
};

struct text {
  char *bytes;
  size_t length;
};

extern uint8_t fu4_parse_document(const uint8_t *text, size_t length, uint64_t slots);
extern uint8_t fu4_parse_script(uint8_t language, const uint8_t *text, size_t length, uint64_t slots);
extern uint8_t fu4_parse_paths(const uint8_t *root, size_t root_length, const uint8_t *paths, size_t paths_length,
                               const uint32_t *ends, size_t count, uint64_t slots);
extern uint8_t fu4_read_text(const uint8_t *root, size_t root_length, const uint8_t *path, size_t path_length,
                             uint64_t slots);
extern bool fu4_path_exists(const uint8_t *root, size_t root_length, const uint8_t *path, size_t path_length);
extern int32_t blood_last_trap_code(void);
extern const char *blood_last_trap_msg(void);

static struct {
  napi_status (*create_function)(napi_env, const char *, size_t, napi_callback, void *, napi_value *);
  napi_status (*set_named_property)(napi_env, napi_value, const char *, napi_value);
  napi_status (*create_string_utf8)(napi_env, const char *, size_t, napi_value *);
  napi_status (*create_double)(napi_env, double, napi_value *);
  napi_status (*get_boolean)(napi_env, bool, napi_value *);
  napi_status (*get_null)(napi_env, napi_value *);
  napi_status (*create_object)(napi_env, napi_value *);
  napi_status (*create_array)(napi_env, napi_value *);
  napi_status (*set_element)(napi_env, napi_value, uint32_t, napi_value);
  napi_status (*get_element)(napi_env, napi_value, uint32_t, napi_value *);
  napi_status (*get_array_length)(napi_env, napi_value, uint32_t *);
  napi_status (*create_external_buffer)(napi_env, size_t, void *, napi_finalize, void *, napi_value *);
  napi_status (*get_cb_info)(napi_env, napi_callback_info, size_t *, napi_value *, napi_value *, void **);
  napi_status (*get_value_string_utf8)(napi_env, napi_value, char *, size_t, size_t *);
  napi_status (*throw_error)(napi_env, const char *, const char *);
  napi_status (*throw_type_error)(napi_env, const char *, const char *);
} node;

static struct slot *slot_at(uint64_t slots, uint64_t index) { return (struct slot *)(uintptr_t)slots + index; }

static uint8_t *append(uint8_t *at, const void *bytes, size_t length) {
  if (length > 0) {
    memcpy(at, bytes, length);
  }
  return at + length;
}

void fu4_reply_encoded(uint64_t slots, uint64_t index, const uint32_t *header, size_t headers,
                       const uint32_t *semantic, size_t semantics, const uint32_t *concrete, size_t concretes,
                       const uint32_t *children, size_t child_count, const uint32_t *errors, size_t error_count,
                       const uint32_t *spans, size_t span_count, const uint16_t *blob, size_t units) {
  struct slot *slot = slot_at(slots, index);
  size_t words = headers + semantics + concretes + child_count + error_count + span_count;
  size_t length = words * sizeof(uint32_t) + units * sizeof(uint16_t);
  uint8_t *at = malloc(length);
  if (at == NULL) {
    return;
  }
  slot->bytes = at;
  slot->length = length;
  slot->state = ENCODED;
  at = append(at, header, headers * sizeof(uint32_t));
  at = append(at, semantic, semantics * sizeof(uint32_t));
  at = append(at, concrete, concretes * sizeof(uint32_t));
  at = append(at, children, child_count * sizeof(uint32_t));
  at = append(at, errors, error_count * sizeof(uint32_t));
  at = append(at, spans, span_count * sizeof(uint32_t));
  append(at, blob, units * sizeof(uint16_t));
}

void fu4_reply_unreadable(uint64_t slots, uint64_t index) { slot_at(slots, index)->state = UNREADABLE; }

void fu4_reply_failed(uint64_t slots, uint64_t index, int32_t code) {
  struct slot *slot = slot_at(slots, index);
  slot->state = FAILED;
  slot->code = code;
}

void fu4_reply_timed(uint64_t slots, uint64_t index, uint64_t from, uint64_t to) {
  struct slot *slot = slot_at(slots, index);
  slot->from = from;
  slot->to = to;
}

void fu4_reply_text(uint64_t slots, const uint8_t *bytes, size_t length) {
  struct slot *slot = slot_at(slots, 0);
  slot->bytes = malloc(length + 1);
  if (slot->bytes == NULL) {
    return;
  }
  append(slot->bytes, bytes, length);
  slot->length = length;
  slot->state = ENCODED;
}

static void release(napi_env env, void *bytes, void *hint) {
  (void)env;
  (void)hint;
  free(bytes);
}

static napi_value refused(napi_env env, const char *message) {
  node.throw_error(env, NULL, message);
  return NULL;
}

static bool appended(napi_env env, napi_value value, struct text *into, size_t *capacity) {
  size_t length = 0;
  if (node.get_value_string_utf8(env, value, NULL, 0, &length) != NAPI_OK) {
    return false;
  }
  size_t needed = into->length + length + 1;
  if (needed > *capacity) {
    size_t larger = needed * 2;
    char *moved = realloc(into->bytes, larger);
    if (moved == NULL) {
      return false;
    }
    into->bytes = moved;
    *capacity = larger;
  }
  if (node.get_value_string_utf8(env, value, into->bytes + into->length, length + 1, &length) != NAPI_OK) {
    return false;
  }
  into->length += length;
  return true;
}

static bool arguments(napi_env env, napi_callback_info info, size_t wanted, napi_value *given) {
  size_t count = MOST_ARGUMENTS;
  return node.get_cb_info(env, info, &count, given, NULL, NULL) == NAPI_OK && count >= wanted;
}

static bool texts(napi_env env, napi_callback_info info, size_t count, struct text *found) {
  napi_value given[MOST_ARGUMENTS];
  if (!arguments(env, info, count, given)) {
    node.throw_type_error(env, NULL, "fu4 was called with too few arguments");
    return false;
  }
  for (size_t index = 0; index < count; index += 1) {
    size_t capacity = 0;
    if (!appended(env, given[index], &found[index], &capacity)) {
      node.throw_type_error(env, NULL, "fu4 takes its arguments as strings");
      return false;
    }
  }
  return true;
}

static const uint8_t *bytes_of(struct text text) { return text.length == 0 ? NULL : (const uint8_t *)text.bytes; }

static napi_value buffer_of(napi_env env, struct slot *slot) {
  napi_value buffer;
  if (node.create_external_buffer(env, slot->length, slot->bytes, release, NULL, &buffer) != NAPI_OK) {
    return NULL;
  }
  slot->bytes = NULL;
  return buffer;
}

static napi_value encoded(napi_env env, struct slot *slot) {
  if (slot->state != ENCODED) {
    return refused(env, blood_last_trap_code() == 0 ? "fu4 ran out of memory" : blood_last_trap_msg());
  }
  napi_value buffer = buffer_of(env, slot);
  free(slot->bytes);
  return buffer == NULL ? refused(env, "fu4 could not hand the trees to Node.js") : buffer;
}

static napi_value parse_text(napi_env env, napi_callback_info info) {
  struct text given[1] = {{NULL, 0}};
  struct slot slot = {0};
  napi_value answer = NULL;
  if (texts(env, info, 1, given)) {
    fu4_parse_document(bytes_of(given[0]), given[0].length, (uint64_t)(uintptr_t)&slot);
    answer = encoded(env, &slot);
  }
  free(given[0].bytes);
  return answer;
}

static bool named(struct text text, const char *name) {
  return text.length == strlen(name) && memcmp(text.bytes, name, text.length) == 0;
}

static napi_value unknown_language(napi_env env, struct text language) {
  size_t length = language.length + sizeof("fu4 cannot parse  scripts");
  char *message = malloc(length);
  if (message == NULL) {
    return refused(env, "fu4 cannot parse the script");
  }
  snprintf(message, length, "fu4 cannot parse %s scripts", language.bytes);
  refused(env, message);
  free(message);
  return NULL;
}

static napi_value parse_script(napi_env env, napi_callback_info info) {
  struct text given[2] = {{NULL, 0}, {NULL, 0}};
  struct slot slot = {0};
  napi_value answer = NULL;
  if (texts(env, info, 2, given)) {
    bool bash = named(given[0], "bash");
    if (bash || named(given[0], "powershell")) {
      fu4_parse_script(bash ? 0 : 1, bytes_of(given[1]), given[1].length, (uint64_t)(uintptr_t)&slot);
      answer = encoded(env, &slot);
    } else {
      answer = unknown_language(env, given[0]);
    }
  }
  free(given[0].bytes);
  free(given[1].bytes);
  return answer;
}

static napi_value read_text(napi_env env, napi_callback_info info) {
  struct text given[2] = {{NULL, 0}, {NULL, 0}};
  struct slot slot = {0};
  napi_value answer = NULL;
  if (texts(env, info, 2, given)) {
    fu4_read_text(bytes_of(given[0]), given[0].length, bytes_of(given[1]), given[1].length,
                  (uint64_t)(uintptr_t)&slot);
    if (slot.state != ENCODED) {
      node.get_null(env, &answer);
    } else if (node.create_string_utf8(env, (const char *)slot.bytes, slot.length, &answer) != NAPI_OK) {
      answer = refused(env, "fu4 could not hand the text to Node.js");
    }
  }
  free(slot.bytes);
  free(given[0].bytes);
  free(given[1].bytes);
  return answer;
}

static napi_value path_exists(napi_env env, napi_callback_info info) {
  struct text given[2] = {{NULL, 0}, {NULL, 0}};
  napi_value answer = NULL;
  if (texts(env, info, 2, given)) {
    node.get_boolean(
        env, fu4_path_exists(bytes_of(given[0]), given[0].length, bytes_of(given[1]), given[1].length), &answer);
  }
  free(given[0].bytes);
  free(given[1].bytes);
  return answer;
}

struct batch {
  struct text root;
  struct text paths;
  uint32_t *ends;
  struct slot *slots;
  uint32_t count;
};

static bool gathered(napi_env env, napi_callback_info info, struct batch *batch) {
  napi_value given[MOST_ARGUMENTS];
  size_t root_capacity = 0;
  size_t paths_capacity = 0;
  if (!arguments(env, info, 2, given) || !appended(env, given[0], &batch->root, &root_capacity) ||
      node.get_array_length(env, given[1], &batch->count) != NAPI_OK) {
    node.throw_type_error(env, NULL, "parsePaths takes a directory and the paths below it");
    return false;
  }
  batch->ends = calloc((size_t)batch->count + 1, sizeof(uint32_t));
  batch->slots = calloc((size_t)batch->count + 1, sizeof(struct slot));
  if (batch->ends == NULL || batch->slots == NULL) {
    refused(env, "fu4 ran out of memory");
    return false;
  }
  for (uint32_t index = 0; index < batch->count; index += 1) {
    napi_value path;
    if (node.get_element(env, given[1], index, &path) != NAPI_OK ||
        !appended(env, path, &batch->paths, &paths_capacity) || batch->paths.length > UINT32_MAX) {
      node.throw_type_error(env, NULL, "parsePaths takes the paths as strings");
      return false;
    }
    batch->ends[index] = (uint32_t)batch->paths.length;
  }
  return true;
}

static struct text path_at(struct batch *batch, uint32_t index) {
  uint32_t from = index == 0 ? 0 : batch->ends[index - 1];
  struct text path = {batch->paths.bytes + from, batch->ends[index] - from};
  return path;
}

static napi_value unreadable_path(napi_env env, struct text path, int32_t code) {
  const char *reason = strerror(code);
  size_t length = path.length + strlen(reason) + 32;
  char *message = malloc(length);
  if (message == NULL) {
    return refused(env, reason);
  }
  snprintf(message, length, "%.*s: %s (os error %d)", (int)path.length, path.bytes, reason, code);
  refused(env, message);
  free(message);
  return NULL;
}

static bool described(napi_env env, napi_value files, uint32_t at, struct text path, struct slot *slot) {
  napi_value file;
  napi_value name;
  napi_value from;
  napi_value to;
  if (node.create_object(env, &file) != NAPI_OK ||
      node.create_string_utf8(env, path.bytes, path.length, &name) != NAPI_OK ||
      node.create_double(env, (double)slot->from, &from) != NAPI_OK ||
      node.create_double(env, (double)slot->to, &to) != NAPI_OK ||
      node.set_named_property(env, file, "path", name) != NAPI_OK ||
      node.set_named_property(env, file, "startedAt", from) != NAPI_OK ||
      node.set_named_property(env, file, "endedAt", to) != NAPI_OK) {
    return false;
  }
  if (slot->state == ENCODED) {
    napi_value source = buffer_of(env, slot);
    if (source == NULL || node.set_named_property(env, file, "source", source) != NAPI_OK) {
      return false;
    }
  }
  return node.set_element(env, files, at, file) == NAPI_OK;
}

static napi_value listed(napi_env env, struct batch *batch) {
  napi_value files;
  uint32_t kept = 0;
  if (node.create_array(env, &files) != NAPI_OK) {
    return refused(env, "fu4 could not hand the files to Node.js");
  }
  for (uint32_t index = 0; index < batch->count; index += 1) {
    struct slot *slot = &batch->slots[index];
    struct text path = path_at(batch, index);
    if (slot->state == FAILED) {
      return unreadable_path(env, path, slot->code);
    }
    if (slot->state != SKIPPED) {
      if (!described(env, files, kept, path, slot)) {
        return refused(env, "fu4 could not hand the files to Node.js");
      }
      kept += 1;
    }
  }
  return files;
}

static napi_value parse_paths(napi_env env, napi_callback_info info) {
  struct batch batch = {{NULL, 0}, {NULL, 0}, NULL, NULL, 0};
  napi_value files = NULL;
  if (gathered(env, info, &batch)) {
    fu4_parse_paths(bytes_of(batch.root), batch.root.length, bytes_of(batch.paths), batch.paths.length, batch.ends,
                    batch.count, (uint64_t)(uintptr_t)batch.slots);
    files = blood_last_trap_code() == 0 ? listed(env, &batch) : refused(env, blood_last_trap_msg());
  }
  for (uint32_t index = 0; batch.slots != NULL && index < batch.count; index += 1) {
    free(batch.slots[index].bytes);
  }
  free(batch.slots);
  free(batch.ends);
  free(batch.paths.bytes);
  free(batch.root.bytes);
  return files;
}

static void *symbol(const char *name) {
#ifdef _WIN32
  return (void *)GetProcAddress(GetModuleHandleA(NULL), name);
#else
  return dlsym(RTLD_DEFAULT, name);
#endif
}

static bool exported(napi_env env, napi_value exports, const char *name, napi_callback callback) {
  napi_value function;
  return node.create_function(env, name, (size_t)-1, callback, NULL, &function) == NAPI_OK &&
         node.set_named_property(env, exports, name, function) == NAPI_OK;
}

static bool resolved(void) {
  node.create_function = symbol("napi_create_function");
  node.set_named_property = symbol("napi_set_named_property");
  node.create_string_utf8 = symbol("napi_create_string_utf8");
  node.create_double = symbol("napi_create_double");
  node.get_boolean = symbol("napi_get_boolean");
  node.get_null = symbol("napi_get_null");
  node.create_object = symbol("napi_create_object");
  node.create_array = symbol("napi_create_array");
  node.set_element = symbol("napi_set_element");
  node.get_element = symbol("napi_get_element");
  node.get_array_length = symbol("napi_get_array_length");
  node.create_external_buffer = symbol("napi_create_external_buffer");
  node.get_cb_info = symbol("napi_get_cb_info");
  node.get_value_string_utf8 = symbol("napi_get_value_string_utf8");
  node.throw_error = symbol("napi_throw_error");
  node.throw_type_error = symbol("napi_throw_type_error");
  return node.create_function != NULL && node.set_named_property != NULL && node.create_string_utf8 != NULL &&
         node.create_double != NULL && node.get_boolean != NULL && node.get_null != NULL &&
         node.create_object != NULL && node.create_array != NULL && node.set_element != NULL &&
         node.get_element != NULL && node.get_array_length != NULL && node.create_external_buffer != NULL &&
         node.get_cb_info != NULL && node.get_value_string_utf8 != NULL && node.throw_error != NULL &&
         node.throw_type_error != NULL;
}

uint64_t fu4_napi_init(uint64_t env_bits, uint64_t exports_bits) {
  napi_env env = (napi_env)(uintptr_t)env_bits;
  napi_value exports = (napi_value)(uintptr_t)exports_bits;
  if (!resolved() || !exported(env, exports, "parsePaths", parse_paths) ||
      !exported(env, exports, "parseText", parse_text) || !exported(env, exports, "parseScript", parse_script) ||
      !exported(env, exports, "readText", read_text) || !exported(env, exports, "pathExists", path_exists)) {
    return 0;
  }
  return exports_bits;
}
