SHELL := /bin/sh
.DEFAULT_GOAL := help
AIGLASS_LANG ?= en
aiglass_text = $(if $(filter zh,$(AIGLASS_LANG)),$(2),$(1))

# Set these to a complete V821 sun300iw1 BSP. No V851 headers or AGLink libs.
V821_STAGING ?=
V821_KERNEL_HEADERS ?=
MPP_ROOT := $(V821_STAGING)/usr/include/eyesee-mpp
OUTPUT := output
MPP_CFLAGS ?=
CPPFLAGS += -D_FILE_OFFSET_BITS=64
CFLAGS ?= -O2
INCLUDES := $(V821_STAGING)/usr/include \
    $(V821_STAGING)/usr/include/libcedarc/include \
    $(V821_STAGING)/usr/include/libcedarc/base/include \
    $(V821_KERNEL_HEADERS)/include $(V821_KERNEL_HEADERS)/include/bsp \
    $(MPP_ROOT)/system/public/include $(MPP_ROOT)/system/public/include/utils \
    $(MPP_ROOT)/system/public/libion/include \
    $(MPP_ROOT)/middleware/config $(MPP_ROOT)/middleware/include \
    $(MPP_ROOT)/middleware/include/utils $(MPP_ROOT)/middleware/include/media \
    $(MPP_ROOT)/middleware/include/media/utils $(MPP_ROOT)/middleware/media/include \
    $(MPP_ROOT)/middleware/media/include/component \
    $(MPP_ROOT)/middleware/media/LIBRARY/libcedarc/include \
    $(MPP_ROOT)/middleware/media/LIBRARY/libisp/include \
    $(MPP_ROOT)/middleware/media/LIBRARY/libisp/include/device \
    $(MPP_ROOT)/middleware/media/LIBRARY/libisp/include/V4l2Camera \
    $(MPP_ROOT)/middleware/media/LIBRARY/AudioLib/midware/encoding/include \
    $(MPP_ROOT)/middleware/media/LIBRARY/include_FsWriter \
    $(MPP_ROOT)/middleware/media/LIBRARY/include_muxer

.PHONY: help all check clean
help:
	@echo '$(call aiglass_text,V821 local MPP library (no UI executable or dependencies on AGLink or RT Media),V821 本地 MPP 库（不包含 UI 可执行文件，不依赖 AGLink 或 RT Media）)'
	@echo 'make all CC=<V821-gcc> AR=<V821-ar> V821_STAGING=<target> V821_KERNEL_HEADERS=<user_headers>'
	@echo '$(call aiglass_text,Use MPP_CFLAGS for the exact flags of the matching V821 CDR/IPC target.,通过 MPP_CFLAGS 指定对应 V821 CDR/IPC 目标的编译选项。)'
	@echo '$(call aiglass_text,The host must link this archive followed by its V821 MPP/AIO/AENC/MUX dependencies.,宿主链接此静态库时，需在其后列出依赖的 V821 MPP/AIO/AENC/MUX 库。)'

check:
	@test -n "$(V821_STAGING)" -a -f "$(MPP_ROOT)/middleware/include/media/mpi_vi.h" || \
	    { echo '$(call aiglass_text,Missing complete V821 MPP development headers,缺少完整的 V821 MPP 开发头文件)' >&2; exit 1; }
	@test -f "$(MPP_ROOT)/middleware/config/mpp_config.mk" || \
	    { echo '$(call aiglass_text,Missing target mpp_config.mk,缺少目标端 mpp_config.mk)' >&2; exit 1; }
	@test -n "$(V821_KERNEL_HEADERS)" -a -d "$(V821_KERNEL_HEADERS)/include/bsp" || \
	    { echo '$(call aiglass_text,Missing V821 BSP user headers,缺少 V821 BSP 用户态头文件)' >&2; exit 1; }

all: check $(OUTPUT)/libv821_mpp_media.a $(OUTPUT)/include/vm_media.h

$(OUTPUT)/vm_media.o: vm_media.c vm_media.h ../aiglass-apps/apps/src/misc/media_owner.h | check
	mkdir -p $(OUTPUT)
	$(CC) $(CPPFLAGS) $(CFLAGS) $(MPP_CFLAGS) -std=gnu11 -Wall -Wextra -pthread \
	    $(addprefix -I,$(INCLUDES)) -MMD -MP -c $< -o $@

$(OUTPUT)/libv821_mpp_media.a: $(OUTPUT)/vm_media.o
	$(AR) rcs $@ $^

$(OUTPUT)/include/vm_media.h: vm_media.h
	mkdir -p $(OUTPUT)/include
	cp $< $@

clean:
	rm -f $(OUTPUT)/vm_media.o $(OUTPUT)/vm_media.d $(OUTPUT)/libv821_mpp_media.a $(OUTPUT)/include/vm_media.h

-include $(OUTPUT)/vm_media.d
