# Shared by the standalone Bash build and release tools.
# Pass fully expanded English and Chinese strings as separate arguments.
aiglass_message() {
	if [[ "${AIGLASS_LANG:-en}" == zh ]]; then
		printf '%s\n' "$2"
	else
		printf '%s\n' "$1"
	fi
}
