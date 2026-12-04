import random

from flask import Flask, jsonify, render_template, request

app = Flask(__name__)

MIN_PLAYERS = 2
MAX_PLAYERS = 10
ROWS = 12  # 세로 가로줄 개수(단계 수)


def make_rungs(n, rows=ROWS):
    """n명 기준 사다리 가로줄 생성. rungs[r][i] 는 i열과 i+1열을 잇는 가로줄."""
    rungs = []
    for _ in range(rows):
        row = [False] * (n - 1)
        for i in range(n - 1):
            if i > 0 and row[i - 1]:  # 바로 옆에 가로줄이 있으면 겹치지 않도록 건너뜀
                continue
            row[i] = random.random() < 0.5
        rungs.append(row)
    return rungs


def trace(rungs, start, n):
    """start 열에서 출발해 내려갔을 때 도착하는 열 인덱스를 반환."""
    col = start
    for row in rungs:
        if col < n - 1 and row[col]:
            col += 1
        elif col > 0 and row[col - 1]:
            col -= 1
    return col


@app.route("/")
def index():
    return render_template("index.html")


@app.post("/api/ladder")
def create_ladder():
    data = request.get_json(silent=True) or {}
    names = [str(x).strip() for x in data.get("names", [])]
    results = [str(x).strip() for x in data.get("results", [])]

    n = len(names)
    if not (MIN_PLAYERS <= n <= MAX_PLAYERS):
        return jsonify(error=f"참여자는 {MIN_PLAYERS}~{MAX_PLAYERS}명이어야 합니다."), 400
    if any(not name for name in names):
        return jsonify(error="모든 참여자 이름을 입력하세요."), 400
    if len(set(names)) != n:
        return jsonify(error="중복된 이름이 있습니다."), 400

    # 결과 항목이 없으면 기본값 사용
    results = (results + [""] * n)[:n]
    results = [r or f"결과 {i + 1}" for i, r in enumerate(results)]

    rungs = make_rungs(n)
    mapping = []
    for start, name in enumerate(names):
        end = trace(rungs, start, n)
        mapping.append({"name": name, "result": results[end]})

    return jsonify(rungs=rungs, names=names, results=results, mapping=mapping)


if __name__ == "__main__":
    app.run(debug=True)
