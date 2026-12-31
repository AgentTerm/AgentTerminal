#include <stddef.h>
#include <stdint.h>

#define CRC32_POLY 0xEDB88320u

typedef struct {
  uint32_t table[256];
  int ready;
} Crc32;

static Crc32 state;

static void crc32_init(Crc32 *crc) {
  for (uint32_t index = 0; index < 256; index++) {
    uint32_t value = index;
    for (int bit = 0; bit < 8; bit++)
      value = (value & 1u) ? (value >> 1) ^ CRC32_POLY : value >> 1;
    crc->table[index] = value;
  }
  crc->ready = 1;
}

/* Checksum of one upload chunk. Pass the previous result as `seed`
 * to continue a stream; start with 0. */
__attribute__((export_name("crc32")))
uint32_t crc32(const uint8_t *data, size_t length, uint32_t seed) {
  if (!state.ready) crc32_init(&state);
  uint32_t sum = ~seed;
  for (size_t offset = 0; offset < length; offset++)
    sum = state.table[(sum ^ data[offset]) & 0xFFu] ^ (sum >> 8);
  return ~sum;
}
