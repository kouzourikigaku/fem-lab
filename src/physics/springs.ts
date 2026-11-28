/**
 * 1次元のバネの列(棒を要素に切ったもの)を、FEM と同じ手順で解く。
 * 要素 i は節点 i と i+1 をつなぐバネ(剛性 k[i])。節点 0 を固定し、各節点の荷重 f を与えて変位 u を求める。
 * 手順: 要素の剛性 [[k,−k],[−k,k]] を全体の K に足し込む → 固定した節点の行と列を除く → K u = F を解く。
 */
export function assemble(k: number[]): number[][] {
  const n = k.length + 1;
  const K = Array.from({ length: n }, () => new Array<number>(n).fill(0));
  k.forEach((ki, i) => {
    K[i][i] += ki;
    K[i][i + 1] -= ki;
    K[i + 1][i] -= ki;
    K[i + 1][i + 1] += ki;
  });
  return K;
}

/** 連立方程式 A x = b(ガウスの消去法。部分ピボット) */
export function solve(A: number[][], b: number[]): number[] {
  const n = b.length;
  const M = A.map((r, i) => [...r, b[i]]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    [M[c], M[p]] = [M[p], M[c]];
    for (let r = c + 1; r < n; r++) {
      const f = M[r][c] / M[c][c];
      for (let j = c; j <= n; j++) M[r][j] -= f * M[c][j];
    }
  }
  const x = new Array<number>(n).fill(0);
  for (let r = n - 1; r >= 0; r--) {
    let s = M[r][n];
    for (let j = r + 1; j < n; j++) s -= M[r][j] * x[j];
    x[r] = s / M[r][r];
  }
  return x;
}

/** 節点 0 を固定して解く。返り値は全節点の変位(節点 0 は 0)と、各要素の伸び(負なら縮み)と要素の力 */
export function solveChain(k: number[], f: number[]) {
  const K = assemble(k);
  const Kr = K.slice(1).map((r) => r.slice(1));
  const u = [0, ...solve(Kr, f.slice(1))];
  const elong = k.map((_, i) => u[i + 1] - u[i]);
  const force = k.map((ki, i) => ki * elong[i]);
  return { K, u, elong, force };
}
