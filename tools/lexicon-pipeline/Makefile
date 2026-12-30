NODE ?= node
RAW := data/raw
OUT := output
VERSION ?= 0.1.0-draft
TILESET_VERSION ?= 0.2.0-draft
BUILD_DATE ?= 2026-12-30

.PHONY: fetch-kaikki fetch-crubadan fetch-leipzig fetch-opus fetch-wikipedia fetch-madlad fetch-mc4 fetch-speech fetch-corpus audit review lexicon test

# Kaikki (English Wiktionary extract for Shona). Licence: CC BY-SA 3.0.
fetch-kaikki:
	mkdir -p $(RAW)
	curl -fL --retry 2 -o $(RAW)/kaikki-shona.jsonl https://kaikki.org/dictionary/Shona/kaikki.org-dictionary-Shona.jsonl

# Crúbadán Shona word list with counts. Licence: CC BY 4.0.
# Note: crubadan.org was unreachable from the build VM on 2026-12-30.
fetch-crubadan:
	mkdir -p $(RAW)
	curl -fL --retry 2 --connect-timeout 30 -o $(RAW)/sna.zip http://crubadan.org/files/sna.zip

# Leipzig Corpora Collection Shona web corpus (10K sentences).
# Note: downloads.wortschatz-leipzig.de was unreachable from the build VM on 2026-12-30.
fetch-leipzig:
	mkdir -p $(RAW)
	curl -fL --retry 2 --connect-timeout 30 -o $(RAW)/sna_web_2012_10K.tar.gz https://downloads.wortschatz-leipzig.de/corpora/sna_web_2012_10K.tar.gz

# OPUS parallel corpora, Shona side only is used by the audit (CC0 / CC BY / CC BY-SA).
fetch-opus:
	mkdir -p $(RAW)
	curl -fL --retry 2 -o $(RAW)/opus-bible-uedin.en-sn.zip https://object.pouta.csc.fi/OPUS-bible-uedin/v1/moses/en-sn.txt.zip
	curl -fL --retry 2 -o $(RAW)/opus-Tatoeba.en-sn.zip https://object.pouta.csc.fi/OPUS-Tatoeba/v2023-04-12/moses/en-sn.txt.zip
	curl -fL --retry 2 -o $(RAW)/opus-translatewiki.en-sn.zip https://object.pouta.csc.fi/OPUS-translatewiki/v2026-07-01/moses/en-sn.txt.zip
	curl -fL --retry 2 -o $(RAW)/opus-wikimedia.en-sn.zip https://object.pouta.csc.fi/OPUS-wikimedia/v20260327/moses/en-sn.txt.zip
	curl -fL --retry 2 -o $(RAW)/opus-CCAligned.en-sn.zip https://object.pouta.csc.fi/OPUS-CCAligned/v1/moses/en-sn.txt.zip

# Shona Wikipedia plain-text dump. Licence: CC BY-SA 4.0.
fetch-wikipedia:
	mkdir -p $(RAW)
	curl -fL --retry 2 -o $(RAW)/snwiki_01_of_01.txt.gz https://huggingface.co/datasets/ffatty/plaintext-wikipedia-full-shona/resolve/main/data/snwiki_01_of_01.txt.gz

# MADLAD-400 clean Shona. Licence: ODC-BY. 92 MB.
fetch-madlad:
	mkdir -p $(RAW)
	curl -fL --retry 2 -o $(RAW)/madlad-sn-clean.jsonl.gz https://huggingface.co/datasets/allenai/MADLAD-400/resolve/main/data/sn/sn_clean_0000.jsonl.gz

# mC4 Shona. Licence: ODC-BY. 8 shards, about 231 MB total. Noisy.
fetch-mc4:
	mkdir -p $(RAW)
	for i in 0 1 2 3 4 5 6 7; do \
		n=$$(printf "%05d" $$i); \
		curl -fL --retry 2 -o "$(RAW)/c4-sn-$$n.json.gz" "https://huggingface.co/datasets/allenai/c4/resolve/1ddc917116b730e1859edef32896ec5c16be51d0/multilingual/c4-sn.tfrecord-$$n-of-00008.json.gz" || exit 1; \
	done

# Shona speech transcripts. Licence: CC BY 4.0.
fetch-speech:
	mkdir -p $(RAW)
	curl -fL --retry 2 -o $(RAW)/shona-speech-manifest.jsonl https://huggingface.co/datasets/Professor/shona-speech-data/resolve/main/manifest.jsonl

fetch-corpus: fetch-opus fetch-wikipedia fetch-madlad fetch-mc4 fetch-speech

# Stage 0 audit. Reads data/raw and writes output/audit-report.{json,md} plus TSV word lists.
audit:
	$(NODE) src/audit.ts

# Stage 1 curator review CSV lists (clear-licence forms in 2+ sources).
review:
	$(NODE) --max-old-space-size=4096 src/review.ts

# Phase 3 draft lexicon build from both review CSVs (unglossed entries become needs_gloss).
lexicon:
	$(NODE) src/build.ts --version=$(VERSION) --tileset-version=$(TILESET_VERSION) --build-date=$(BUILD_DATE)

# Core rules tests, engine tests and pipeline tests.
test:
	cd ../../packages/core && $(NODE) --test src/*.test.ts
	cd ../../packages/engine && $(NODE) --test src/*.test.ts
	$(NODE) --test src/*.test.ts
