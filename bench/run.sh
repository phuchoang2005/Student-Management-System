#!/usr/bin/env bash
# Task supplies overrides. Keep k6 windows sequential unless a scenario requires a monitor.
set -eu
# Task templates resolve before the task's .env is loaded. Only override values
# from that file when a CLI argument or shell setting was actually supplied.
for key in SCALE SCENARIO SEED VUS DURATION WARMUP_DURATION COOLDOWN_DURATION \
  BENCH_BASE_URL BM_ONLY BASELINE REPS JMH_REGEX SOAK_DURATION IP_SUITE_SCALE \
  BLAST_RADIUS_CONTROL PROMETHEUS_RW K6_PROMETHEUS_RW_SERVER_URL K6_PROMETHEUS_RW_TREND_STATS; do
  input=INPUT_$key
  if [[ -n ${!input:-} ]]; then export "$key=${!input}"; fi
done
export DB_PORT=${DB_PORT:-${MYSQL_PORT:-3306}}
export K6_PROMETHEUS_RW_SERVER_URL=${K6_PROMETHEUS_RW_SERVER_URL:-http://localhost:9090/api/v1/write}
export K6_PROMETHEUS_RW_TREND_STATS=${K6_PROMETHEUS_RW_TREND_STATS:-"p(50),p(95),p(99)"}
base=${BENCH_BASE_URL:-http://localhost:8080}
scale=${SCALE:-S1}
reps=${REPS:-1}
filter=${BM_ONLY:-}
timings=(--env "DURATION=${DURATION:-30s}" --env "WARMUP_DURATION=${WARMUP_DURATION:-15s}" --env "COOLDOWN_DURATION=${COOLDOWN_DURATION:-5s}")

seed() {
  local value=${SEED:-$(date +%Y%m%d%H%M%S)}
  npm run seed -- --scale="$scale" --seed="$value" --force
  node seed/manifest.js --scale="$scale"
  docker exec management-mysql sh -c 'exec mysql -uroot -p"$MYSQL_ROOT_PASSWORD" -e "$1"' sh \
    "SET GLOBAL slow_query_log='ON'; SET GLOBAL long_query_time=0.1; TRUNCATE TABLE performance_schema.events_statements_summary_by_digest;" \
    || echo 'Warning: MySQL diagnostics unavailable' >&2
  echo "Seeded $scale with seed $value"
}

load_test() {
  local name=$1 prefix=$2
  shift 2
  if [[ ${PROMETHEUS_RW:-1} == 1 ]]; then set -- "$@" --out experimental-prometheus-rw; fi
  if [[ $name != ci-smoke ]]; then set -- "$@" --summary-trend-stats='min,med,avg,p(90),p(95),p(99),max'; fi
  mkdir -p out
  k6 run --env "BASE_URL=$base" --env "SCALE=$scale" "$@" \
    --summary-export="out/$prefix-$(date +%Y%m%dT%H%M%S).json" "scenarios/$name.js"
}

scenario() {
  load_test "$1" "$1-$scale" "${timings[@]}" --env "VUS=${VUS:-20}" --env "BM_ONLY=$filter"
}

# Never include write, auth or destructive scenarios in this loop.
all_reads() {
  local name
  for name in student-search book-search course-list enrollment-list me-reads; do
    scenario "$name" || echo "$name failed or exceeded thresholds, continuing" >&2
  done
}

report() {
  node report.js --scale="$scale" --reps="$reps" ${BASELINE:+--baseline="$BASELINE"}
}

full_catalog() (
  for scale in S1 S2 S3; do
    seed
    for ((i=0; i<reps; i++)); do all_reads; done
    report
  done
  node scale-sweep.js
)

pool_sweep() {
  local v
  for v in 5 10 20 40; do
    load_test enrollment-list "enrollment-list-$scale-vu$v" "${timings[@]}" \
      --env "VUS=$v" --env BM_ONLY=BM_ENR_002 || echo "VUS=$v failed, continuing" >&2
  done
  node xc003-report.js --scale="$scale"
}

auth_ramp() {
  load_test auth-login "auth-login-$scale" "${timings[@]}" \
    --env BM_ONLY=BM_IDN_001_VU01,BM_IDN_001_VU10,BM_IDN_001_VU25,BM_IDN_001_VU50,BM_IDN_001_VU100
}

stop_child() {
  kill -"${2:-TERM}" "$1" 2>/dev/null || true
  wait "$1" 2>/dev/null || true
}

blast_radius() (
  mkdir -p out
  (
    trap 'stop_child "$control"; exit' TERM
    while true; do
      k6 run --env "BASE_URL=$base" --env "SCALE=$scale" --env "BM_ONLY=${BLAST_RADIUS_CONTROL:-BM_STU_005}" \
        --env DURATION=10s --env WARMUP_DURATION=1s --env COOLDOWN_DURATION=1s --quiet \
        --summary-export="out/auth-blast-radius-control-$scale-$(date +%Y%m%dT%H%M%S).json" \
        scenarios/student-search.js >/dev/null &
      control=$!
      wait "$control" || sleep 1
    done
  ) &
  loop=$!
  trap 'stop_child "$loop"' EXIT
  auth_ramp
)

soak() (
  mkdir -p out
  node monitor-soak.js --scale="$scale" --base-url="$base" --interval=30 &
  monitor=$!
  trap 'stop_child "$monitor" INT' EXIT
  load_test mixed-soak "mixed-soak-$scale" --env "SOAK_DURATION=${SOAK_DURATION:-30m}"
)

cascade() {
  local since status=0
  since=$(date -u +%Y-%m-%dT%H:%M:%S.000Z)
  load_test cascade-delete "cascade-delete-$scale" || status=$?
  node seed/cascade-drain.js --since="$since" --scale="$scale" --timeout=120 || status=$?
  echo "Restore the $scale dataset before running another benchmark."
  return "$status"
}

jmh() (
  cd ../apps/backend
  ./mvnw --batch-mode --no-transfer-progress test-compile dependency:build-classpath \
    -Dmdep.outputFile=target/jmh-classpath.txt -DincludeScope=test
  java -cp "target/classes:target/test-classes:$(cat target/jmh-classpath.txt)" \
    org.openjdk.jmh.Main -rf json -rff target/jmh-result.json ${JMH_REGEX:+"$JMH_REGEX"}
)

case "$1" in
  seed) seed ;;
  run) scenario "${SCENARIO:?Specify SCENARIO=name}" ;;
  all) all_reads ;;
  report) report ;;
  ci-smoke) load_test ci-smoke "ci-smoke-$scale" ;;
  auth-ramp) auth_ramp ;;
  cascade-delete) cascade ;;
  xc-003) pool_sweep ;;
  scale-sweep) node scale-sweep.js ;;
  mixed-soak) soak ;;
  full-catalog) full_catalog ;;
  auth-blast-radius) blast_radius ;;
  jmh) jmh ;;
  ip-suite)
    scale=${IP_SUITE_SCALE:-S2}
    pool_sweep
    full_catalog
    seed
    scenario writes
    jmh
    auth_ramp
    blast_radius
    cascade
    ;;
  *) exit 2 ;;
esac
