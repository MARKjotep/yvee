// node_modules/@solidjs/signals/dist/prod/core/error.js
var e = class extends Error {
	constructor(e) {
		let t = Error, n = t.stackTraceLimit;
		n && (t.stackTraceLimit = 0), super(), n && (t.stackTraceLimit = n), this.source = e;
	}
}, t = class extends Error {
	constructor(e, t) {
		try {
			var n = String(t instanceof Error ? t.message : t);
		} catch {}
		super(n, { cause: t }), this.source = e;
	}
};
function n(e) {
	return e instanceof t ? e.cause : e;
}
// node_modules/@solidjs/signals/dist/prod/core/constants.js
var r = 1024, i = 2048, a = 4096, o = 8192, s = 16384, c = 1 << 17, l = 1 << 18, u = 1 << 19, d = 1 << 22, f = 1 << 23, p = 1 << 20, m = 1024, h = 1 << 21, g = 1 << 22, _ = {}, v = {}, y = Symbol("refresh"), b = Set;
// node_modules/@solidjs/signals/dist/prod/core/owner.js
function x(e) {
	let t = e.pe;
	for (; t;) t.R |= 32, x(t), t = t.Ge;
}
var S;
function ee(e) {
	try {
		e();
	} catch (e) {
		S ||= [e], P();
	}
}
function te(e) {
	let t = S;
	if (S = void 0, t && !e) throw t[0];
}
function C(e, t = !1, n) {
	let r = e.R;
	if (r & 64) return;
	t && (n || e.T === null || e.T.me === null && e.T.Le === null || C(e, !1, !0), e.R = r | 64, e.X && (zt(e), (e.m & 1 && e.T?.Re != null || r & 2048 || L.length) && P()));
	let i = n ? e.T.me : e.pe;
	for (n ? e.T.me = null : e.pe = null; i;) i.l &= -33, B(i, M), At(i), i.Me = i, C(i, !0), i = i.Ge;
	if (n || (e.be = 0), t && !n && !(r & 32) && e._parent !== null && !(e._parent.R & 64)) {
		let t = e.Me, n = e.Ge;
		t === null ? e._parent.pe = n : t.Ge = n, n !== null && (n.Me = t), e.Me = null;
	}
	if (w(e, n), t && e.ze) {
		let t = e.ze;
		e.ze = void 0, ee(t);
	}
}
function ne(e, t) {
	let n = e.pe;
	t.Me = null, t.Ge = n, n !== null && (n.Me = t), e.pe = t;
}
function w(e, t) {
	let n = t ? e.T.Le : e.ke;
	if (n) {
		if (t ? e.T.Le = null : e.ke = null, Array.isArray(n)) for (let e = n.length - 1; e >= 0; e--) ee(n[e]);
		else ee(n);
	}
}
function re(e, t) {
	for (; e.l & 4 && e._parent;) e = e._parent;
	if (e.id != null) return oe(e.id, t ? e.be++ : e.be);
	throw Error();
}
function ie(e) {
	return re(e, !0);
}
function ae(e, t, n) {
	return e?.id ?? (t ? n?.id : n?.id == null ? void 0 : ie(n));
}
function oe(e, t) {
	let n = t.toString(36), r = n.length - 1;
	return e + (r ? String.fromCharCode(64 + r) : "") + n;
}
function se() {
	return K;
}
function ce(e, t = K) {
	return t && (t.ke ? Array.isArray(t.ke) ? t.ke.push(e) : t.ke = [t.ke, e] : t.ke = e), e;
}
function le(e = !0) {
	C(this, e), S && !R.Y && te();
}
function ue(e) {
	let t = K, n = e?.transparent ?? !1, r = {
		id: ae(e, n, t),
		l: n ? 4 : 0,
		R: 0,
		Qe: !0,
		Ke: t?.Qe ? t.Ke : t,
		pe: null,
		Ge: null,
		Me: null,
		ke: null,
		A: t?.A || v,
		be: 0,
		T: null,
		_parent: t,
		dispose: le
	};
	return t && ne(t, r), r;
}
function de(e, t) {
	let n = ue(t);
	return X(n, () => e(le.bind(n, !0)));
}
// node_modules/@solidjs/signals/dist/prod/core/scheduler.js
var fe = null, pe = null, me = null, he = null, ge = null, _e = null, ve = null, ye = null, be = null, xe = null, Se = null, Ce = null, we = null, Te = null, Ee = null, De = null, Oe = null, ke = null, Ae = null, je = null, Me = void 0, T = [];
function Ne(e, t = null) {
	let n = {
		ln: [],
		rn: [[], []],
		fn: [],
		eo: null,
		_parent: t,
		P: e,
		Pe: null,
		tt: 0,
		nt: !1,
		nn: null,
		Ue: !1,
		un: !1,
		I: null
	};
	return e || T.push(n), n;
}
var E = null, D = null, O = null;
function Pe(e, t) {
	if (R.Y && !t || D !== null) return j(e);
	O === null ? O = A(e) : Ie(A(e), O), P();
}
function k(e) {
	return e.T.Re = A(e.T.Re);
}
function Fe(e) {
	return e = A(e), T.indexOf(e) === -1 ? null : e;
}
function A(e) {
	for (; e.eo !== null;) e = e.eo;
	return e;
}
function j(e) {
	let t = e && Fe(e), n = D;
	n === null ? (e === null || t) && (D = t || Ne(!1)) : t && Ie(t, n), R.Y || P();
}
function Ie(e, t) {
	e = A(e), t = A(t), e === t || e.P || t.P || (e.eo = t, t.tt += e.tt, t.nt ||= e.nt, I(t.ln, e.ln), I(t.rn[0], e.rn[0]), I(t.rn[1], e.rn[1]), I(t.fn, e.fn), e.I !== null && I(t.I ??= [], e.I), T.splice(T.indexOf(e), 1));
}
function Le(e) {
	return e.tt !== 0 || ze(e.ln, e) || !!ge?.(e);
}
var Re = null;
function ze(e, t, n) {
	for (let r = 0; r < e.length; r++) {
		let i = e[r];
		if (!(!(i.m & 1) || i.R & 64 || i.l & 8192 || i.T.Re !== null && k(i) !== t || n && !n(i, t))) {
			if (i.i === 1) {
				if (Be(i, Re ?? t)) return !0;
			} else for (let e = i.o; e !== null; e = e.t) {
				let n = e.u;
				if ((n.i === 1 && n.m & 1 || n.R & 2048 || n.l & 16384 && n.m === 1) && (e.Ne === n.de || n.T?.U != null) && !(n.R & 64) && Be(n, Re ?? t)) return !0;
			}
		}
	}
	return !1;
}
function Be(e, t) {
	return !xe?.(e) && !(e.R & 32 && Ve(e, t));
}
function Ve(e, t) {
	for (; e?.R & 32;) e = e._parent;
	return e?.l & 256 && e.T?.Re != null && k(e) === A(t);
}
var He = [];
function Ue(e) {
	He.push(e);
}
var We = [];
function Ge(e) {
	B(e, M), e.R &= -4, We.push(e);
}
function Ke(e, t) {
	e.l |= 256, qe(e, t);
}
function qe(e, t) {
	let n = J(e);
	n.Re !== t && (n.Re = t, t.ln.push(e));
}
function Je(e, t) {
	for (let n = e.pe; n !== null; n = n.Ge) n.T?.Re?.P || (n.X !== void 0 && (n.l & 256 || Ke(n, t), n.l |= p), Je(n, t));
}
var M = {
	et: Array(2e3).fill(void 0),
	p: !1,
	Fe: 0,
	Et: 0
}, N = 0, Ye = !1, Xe = !1, Ze = !1, Qe = 0, $e = 0, et = 0;
function P() {
	Xe ? it() : Ye || (Ye = !0, !Qe && !R.Y && queueMicrotask(vt));
}
var tt = Symbol.for("solid-js/root-error-hook"), nt = "[REACTIVITY_HALTED]";
function rt(e) {
	if (Xe) return;
	Xe = !0, te(!0);
	let t = nt, n = e !== void 0 && globalThis.reportError;
	n || e === void 0 ? console.error(t) : console.error(t, e), n && n(e);
}
function it() {
	Ze || (Ze = !0, console.error(nt));
}
var F = class e {
	rn = [[], []];
	Y = !1;
	flush() {
		if (!this.Y) {
			this.Y = !0, kn(), E = null, O = null;
			try {
				Ft(), Tt(M, e._e), this.settle(), N++, Ye = M.Et >= M.Fe || L.length !== 0, this.run(1), this.run(2);
			} finally {
				this.Y = !1, O = null;
			}
		}
	}
	settle() {
		me?.() && Tt(M, e._e);
		let t = D;
		D = null, pe?.(t);
		let n = t !== null && !t.P ? A(t) : null;
		if (n !== null) {
			let e = L.length;
			for (let t = 0; t < e; t++) {
				let e = L[t];
				if (!(e.l & 2304) && (e.T === null || e.T.Re === null || !e.T.Re.P)) {
					if (e.ue === _ && e.m & 4 && e.i !== 1) continue;
					if (e.ue !== _ && !(e.m & 5) && e.T?.me == null && e.T?.Le == null && !e.T?.Te && Ln(e, e.le, e.ue)) {
						e.ue = _, e.l &= -129;
						continue;
					}
					Ke(e, n);
				}
				e.l & 128 && Je(e, n);
			}
			L.length = 0, we?.(n), We.splice(0);
		} else {
			_t();
			for (let e = 0; e < He.length; e++) {
				let t = He[e];
				t.T?.U == null && !t.Ae && V(t);
			}
		}
		He.length &&= 0;
		let r = this.rn;
		this.rn = [[], []];
		for (let e = T.length - 1; e >= 0; e--) {
			let t = T[e];
			Le(t) || (T.splice(e, 1), he?.(t), ot(t), e = T.length);
		}
		Te?.();
		let i = n && Fe(n);
		Ee?.(i);
		let a = i !== null;
		for (let e = 0; e < 2; e++) a && I(i.rn[e], r[e]), this.rn[e] = a || this.rn[e].length ? [].concat(a ? [] : r[e], this.rn[e]) : r[e];
		if (We.length !== 0) {
			let e = We.splice(0).sort((e, t) => e.he - t.he);
			for (let t = 0; t < e.length; t++) e[t].R & 64 || q(e[t]);
		}
		Se?.();
	}
	run(e) {
		let t = this.rn[e - 1];
		t.length && (this.rn[e - 1] = [], yt(t, e));
	}
	enqueue(e, t, n = E) {
		e && (n?.P ? n : this).rn[e - 1].push(t), P();
	}
	notify(e, t, n, r) {
		return ye?.(e, n & t, r) ? !0 : t & 1 ? (n & 1 && E === null && j(null), !0) : !1;
	}
};
function at(e) {
	let t;
	for (let n = 0; n < e.fn.length; n++) {
		let r = e.fn[n], a = r.T?.U?.source;
		if (!(r.R & 64 || r.m & 2 && (r.i || !(r.l & 8388608)) && a !== r && (a?.m ?? 2) & 2) && r.R & 2048) {
			t = 1, e.P || (r.R &= ~i), r.Ae = !1;
			for (let e = r.pe; e !== null; e = e.Ge) e.i && (e.Ae = !1);
			_e?.(r), z(r);
		}
	}
	return e.fn.length = 0, t;
}
function ot(e) {
	let t = at(e);
	for (let t = 0; t < e.ln.length; t++) {
		let n = e.ln[t];
		n.T.Re !== null && k(n) === e && (n.T.Re = null, gt(n));
	}
	t ? R.rn[1].push(() => st(e)) : st(e);
}
function st(e) {
	for (let t = 0; t < 2; t++) I(R.rn[t], e.rn[t]), e.rn[t] = [];
}
function I(e, t) {
	for (let n = 0; n < t.length; n++) e.push(t[n]);
}
var L = [];
function ct(e, t) {
	t.fn.push(e), e.R |= i;
}
function lt(e) {
	L.push(e), R.Y || wn();
}
var ut = 0;
function dt() {
	ut++;
}
function ft(e) {
	e.we = ut;
	let t = !!(e.l & 512) && e.T?.De !== void 0;
	for (let n = e.o; n !== null; n = n.t) {
		let r = n.u;
		r.R & 4 && n.Ne === r.de && (n !== r._ || !e.X) && (r.R |= a), t && r.l & 8 ? r.R |= 256 : (z(r), r.R & 8388608 && wt(r._parent, 1));
	}
}
function pt(e) {
	e.Ae = !0, R.enqueue(e.i, e.W ??= F.q.bind(null, e));
}
function mt(e) {
	return e.ue !== _ && (e.le = e.ue, e.ue = _);
}
function ht(e) {
	return !(e.m & 4) && !!e.T?.Ee && !e.T.Ve && (e.ue = _, !0);
}
function gt(e) {
	if (!e.X) {
		e.l &= -385, mt(e);
		return;
	}
	let t = !!(e.m & 1) && (e.ue === _ || ht(e)), n = e.l & h;
	if (!t && e.T && (e.T.Te = null), e.l = t ? e.l & -1048833 | m : e.l & -3147137, n) {
		let t = e.ue;
		e.ue = _, e.ie = N + 1, W(e, 2, t);
	} else mt(e) && (e.m &= -5, e.T != null && (e.T.Ve = !1, e.T.je = _), e.i && e.i !== 3 && pt(e));
	e.Ie = !1, e.R &= ~r, e.T?.U ?? V(e), e.m & 1 || (e.m &= -5), t || e.T == null || e.T.me === null && e.T.Le === null || F.Ce(e, !1, !0);
}
function _t() {
	for (let e = 0; e < L.length; e++) {
		let t = L[e];
		t.l & 2304 || gt(t);
	}
	L.length = 0;
}
var R = new F();
function vt(e) {
	if ($e > 0) return e ? e() : void 0;
	if (e) {
		Qe++;
		try {
			return e();
		} finally {
			try {
				vt();
			} finally {
				Qe--;
			}
		}
	}
	if (!R.Y && !Xe) {
		for (; Ye;) R.flush();
		te();
	}
}
function yt(e, t) {
	for (let n = 0; n < e.length; n++) e[n](t);
}
// node_modules/@solidjs/signals/dist/prod/core/heap.js
function z(e) {
	M.Fe > e.he && (M.Fe = e.he), xt(e, M);
}
function bt(e, t) {
	let n = (e._parent?.Qe ? e._parent.Ke?.he : e._parent?.he) ?? -1;
	n >= e.he && (e.he = n + 1);
	let r = e.he, i = t.et[r];
	if (i === void 0) t.et[r] = e;
	else {
		let t = i.We;
		t.ve = e, e.We = t, i.We = e;
	}
	r > t.Et && (t.Et = r);
}
function xt(e, t) {
	let n = e.R;
	n & 12 || (n & 1 ? e.R = n & -4 | 10 : (e.R = n | 8, t.p && wt(e)), n & 16 || bt(e, t));
}
function St(e, t) {
	let n = e.R;
	n & 28 || (e.R = n | 16, bt(e, t));
}
function B(e, t) {
	let n = e.R;
	if (!(n & 24)) return;
	e.R = n & -25;
	let r = e.he;
	if (e.We === e) t.et[r] = void 0;
	else {
		let n = e.ve, i = t.et[r], a = n ?? i;
		e === i ? t.et[r] = n : e.We.ve = n, a.We = e.We;
	}
	e.We = e, e.ve = void 0;
}
function Ct(e) {
	if (!e.p) {
		e.p = !0;
		for (let t = 0; t <= e.Et; t++) for (let n = e.et[t]; n !== void 0; n = n.ve) n.R & 8 && wt(n);
	}
}
function wt(e, t = 2) {
	let n = e.R;
	if (!((n & 3) >= t)) {
		e.R = n & -4 | t;
		for (let t = e.o; t !== null; t = t.t) wt(t.u, 1);
	}
}
function Tt(e, t) {
	for (e.p = !1, e.Fe = 0; e.Fe <= e.Et; e.Fe++) {
		let n = e.et[e.Fe];
		for (; n !== void 0;) n.R & 8 ? t(n) : Et(n, e), n = e.et[e.Fe];
	}
	e.Et = 0;
}
function Et(e, t) {
	B(e, t);
	let n = e.he;
	for (let t = e.C; t; t = t.G) {
		let e = t.S;
		e.X && e.he >= n && (n = e.he + 1);
	}
	if (e.he !== n) {
		e.he = n, Dt(e, n);
		for (let n = e.o; n !== null; n = n.t) n.u !== e._parent && St(n.u, t);
	}
}
function Dt(e, t) {
	for (let n = e.pe; n; n = n.Ge) if (n.Qe) Dt(n, t);
	else if (n.he <= t) {
		let e = n.R & 24;
		B(n, M), n.he = t + 1, e && (e & 8 ? xt : St)(n, M), Dt(n, t + 1);
	}
}
// node_modules/@solidjs/signals/dist/prod/core/graph.js
var Ot;
function kt(e) {
	let t = e.S, n = e.G, r = e.t, i = e.en;
	return r === null ? t.Ze = i : r.en = i, i === null ? (t.o = r, r === null && (t.l & 4096 ? Ot(t) : t.T?.Ye && ee(t.T.Ye), t.X && t.l & 32 && !(t.R & 32) && !(t.m & 1) && (jt ? jt.push(t) : Nt(t)))) : i.t = r, n;
}
function V(e) {
	let t = e._, n = t === null ? e.C : t.G;
	if (n !== null) {
		do
			n = kt(n);
		while (n !== null);
		t === null ? e.C = null : t.G = null;
	}
}
function At(e) {
	e.C && (e._ = null, V(e));
}
var jt = null, Mt = (e) => jt = e;
function Nt(e) {
	B(e, M), At(e), C(e, !0);
}
var Pt = new b();
function Ft() {
	if (Pt.size !== 0) {
		for (let e of Pt) !e.o && e.l & 32 && !(e.m & 1) && !(e.R & 96) && Nt(e);
		Pt.clear();
	}
}
function It(e, t) {
	let n = t._;
	if (n !== null && n.S === e) return;
	let r = null, i = t.R & 4;
	if (i && (r = n === null ? t.C : n.G, r !== null && r.S === e)) return r.Ne = t.de, t._ = r;
	let a = e.Ze;
	if (a !== null && a.u === t && (!i || a.Ne === t.de)) return;
	let o = t._ = e.Ze = {
		S: e,
		u: t,
		G: r,
		en: a,
		t: null,
		Ne: t.de
	};
	n === null ? t.C = o : n.G = o, a === null ? e.o = o : a.t = o, dt();
}
// node_modules/@solidjs/signals/dist/prod/core/async.js
function Lt(e, t) {
	return !e.T?.se?.has(t) && ((J(e).se ??= new b()).add(t), !0);
}
function Rt(e, t) {
	let n = e.T?.se;
	return n?.delete(t) ? (n.size || (e.T.se = void 0), !0) : !1;
}
function zt(e) {
	e.T !== null && (e.T.Ee = null);
}
function Bt(e) {
	e.T !== null && (e.T.se = void 0);
}
function Vt(e, t) {
	for (let n = e.C; n; n = n.G) {
		let e = n.S;
		if (!(e.R & 64) && (e === t ? e.m & 1 : e.T?.se?.has(t))) return !0;
	}
	return !1;
}
function Ht(e, t) {
	J(e).fe = !0, t.source && Lt(e, t.source), e.m & 2 || H(e, t.source, t);
}
function H(t, n, r) {
	if (!n) {
		t.T !== null && (t.T.U = null);
		return;
	}
	let i = r instanceof e && r.source === n ? r : t.T?.U;
	J(t).U = i instanceof e && i.source === n ? i : new e(n);
}
function Ut(e, t) {
	for (let n = e.o; n !== null; n = n.t) t(n.u, n);
}
function Wt(e, t) {
	let n = new b(), r = (e) => {
		let i = n.has(e);
		t(e, i) !== !1 && !i && (n.add(e), Ut(e, r));
	};
	Ut(e, r);
}
function Gt(e) {
	e.X && e.l & 32 && !e.o && !(e.R & 32) && !(e.m & 1) && (e.R & 8 ? e.R |= d : Nt(e));
}
function Kt(e) {
	let t;
	if (Wt(e, (e, n) => {
		!n && !e.o && e.l & 32 && (t ??= []).push(e);
	}), t) for (let e of t) Gt(e);
}
function qt(e, n, r) {
	return !(e.l & 256 || r && e.R & 16384 && R.Y && !e.rr) || E ? !1 : (Bt(e), e.T && (e.T.fe = !1), (e.m &= 6) & 2 || H(e), e.ue = n instanceof t ? n : new t(e, n), e.l |= 128 | h, U(e), P(), !0);
}
function Jt(e, t) {
	let n = !1;
	Wt(e, (e, r) => {
		!r && e.T?.U === t && (z(e), n = !0);
	}), n && P();
}
function U(e, t = e) {
	Rt(e, t);
	let n = !1, r;
	if (Wt(e, (i, a) => {
		if (a || t !== e && Vt(i, t) || !Rt(i, t)) return !1;
		i.ie = N;
		let o = i.T?.se?.values().next().value, s = i.m & 2;
		o ? s || H(i, o) : (i.m &= -2, s || H(i), i.l & 256 && !(t.m & 1) && j(k(i)), i.T?.fe && (z(i), n = !0), i.T !== null && (i.T.fe = !1), !i.o && i.l & 32 && (r ??= []).push(i), ke?.(i, e));
	}), r) for (let e of r) Gt(e);
	n && P();
}
function Yt(e) {
	return typeof e == "object" && !!e && typeof e.then == "function";
}
function Xt(e) {
	let t = e.T?.Se;
	t != null && (e.T.Se = null, t());
}
function Zt(t, n, r, i) {
	let a = !1, o = !1;
	if (typeof n == "object" && n && yn(() => {
		a = n[Symbol.asyncIterator], o = !a && Yt(n);
	}), !o && !a) return t.T !== null && (t.T.Ee = null), t.Ie = !1, n;
	J(t).Ee = n, t.T.ce = et || 0x7fffffff, t.T.se = void 0;
	let s, c = (r) => {
		if (t.T?.Ee !== n) return;
		let a = r instanceof e;
		a && t.Ie ? (zt(t), Ht(t, r), t.ie = N) : ((a || !qt(t, r)) && (W(t, a ? 1 : 2, r), a || C(t, !1, !0)), a && U(t), t.ie = N, a || Kt(t), i?.(r, a));
	}, l = (e, i) => {
		if (t.T?.Ee !== n || t.R & 2) return;
		let a = Oe && L.some((e) => e.ue !== _), o = t.m & 4;
		if ($t(t), r) {
			if (!r(e, o, c)) return;
		} else Y(t, () => e);
		t.ue === _ && (t.Ie = !1, V(t)), U(t), P(), (i || !a) && vt(), i?.();
	}, u = () => t.l & 32 && !t.o && !(t.m & 1) ? (Nt(t), !0) : !1, d = (e, r) => {
		let i = e[Symbol.asyncIterator](), a = !1, o = !1, d = !r, f = () => {
			if (!o) {
				o = !0;
				try {
					let e = i.return?.();
					Yt(e) && e.then(void 0, () => {});
				} catch {}
			}
		};
		ce(f, r), J(t).Se = f;
		let p = () => {
			try {
				u() || m();
			} catch (e) {
				c(e);
			}
		}, m = () => {
			let e, r, f = !1, h = !1, g = !0, _ = i.next();
			if ((Yt(_) ? _ : { then: (e) => void e(_) }).then((r) => {
				if (g && d) e = r, f = !0, r.done && (o = !0);
				else if (t.T?.Ee !== n) return;
				else r.done ? (o = !0, a ? (P(), vt()) : l(void 0), u()) : (a = !0, l(r.value, p));
			}, (e) => {
				g && d ? (r = e, h = !0) : t.T?.Ee === n && (o = !0, c(e), u());
			}), g = !1, h) {
				if (o = !0, c(r), d) throw r;
				return !0;
			}
			return f && !e.done ? (s = e.value, a = !0, m()) : f && e.done;
		}, h = m();
		return d = !1, a || h;
	}, f = null, p = (e, t) => {
		let n = !1;
		if (typeof e == "object" && e && yn(() => {
			n = e[Symbol.asyncIterator];
		}), !n) return !1;
		s = void 0;
		let r = d(e, t);
		return t || (f = r), !0;
	};
	if (o) {
		let e = !1, r = !1, i, a = !0;
		if (n.then((r) => {
			if (a) s = r, e = !0;
			else {
				try {
					if (t.T?.Ee === n && !(t.R & 64) && p(r, t)) return;
					l(r);
				} catch (e) {
					c(e);
				}
				u();
			}
		}, (e) => {
			a ? (i = e, r = !0) : (c(e), u());
		}), a = !1, r) throw c(i), i;
		e ? p(s) || (t.Ie = !1) : f = !1;
	}
	if (a && p(n), f !== null) {
		if (!f) {
			if (t.Ie) return t.le;
			throw new e(K);
		}
		t.Ie = !1;
	}
	return s;
}
function Qt(e, t = !1) {
	e.T?.se && Bt(e), e.T?.fe && (e.T.fe = !1), e.m = t ? 0 : e.m & 4, e.T?.U && H(e);
	let n = pn(e);
	n && n.call(e);
}
function $t(e, t = !1) {
	let n = e.T?.se;
	n && (n.delete(e), n.size) ? (e.T.fe = !1, t && (e.m = 1), H(e, n.values().next().value)) : Qt(e, t);
}
function W(n, r, i) {
	r === 2 && !(i instanceof t) && !(i instanceof e) && (i = new t(n, i));
	let a = r === 1 && i instanceof e && i.source;
	a ? (n.m & 2 && (n.T.Te = n.T.U), Lt(n, a)) : Bt(n), n.m = r | (r === 2 ? n.m & 12 ? 8 : 0 : r === 1 && n.m & 8 ? 4 : n.m & 4), a ? H(n, a, i) : J(n).U = i;
	let o = pn(n);
	o ? o.call(n) : en(n, r, i);
}
function en(t, n, r) {
	let i = n === 1 && r instanceof e && r.source;
	Ut(t, (e, a) => {
		e.ie = N, e.l & 16384 || n === 1 && a.Ne !== e.de ? (n !== 1 && Rt(e, t) && U(e, t), z(e), P()) : i && e.T?.se?.has(i) ? E === null && (e.l & 2304) == 256 && R.Y && !be?.(e, i.ie === N) && j(k(e)) : (i || n !== 1 && (e.T?.U !== r || e.T?.se)) && (lt(e), n !== 1 || (e.l & 2304) != 256 || e.i || j(k(e)), W(e, n, r), e.rr?.st(n, r));
	});
}
F._e = (e) => {
	e.i === 3 ? (B(e, M), e.Ae = !0, R.enqueue(2, e.Z)) : e.R & 32 && !(e.R & 65536) ? Ge(e) : q(e);
}, F.Ce = C;
var G = !1, K = null, tn;
function q(t, n = !1) {
	dt();
	let r = t.i, f, p = E, m = fe && (tn = n && (p || tn)), g = t.l & h;
	if (!n) {
		if (B(t, M), t.T !== null && (t.T.Ee = null, Xt(t)), t.l & 256) {
			let e = k(t);
			e.P || t.l & 524288 || (t.l & 8421376 ? e !== D && !(t.m & 4 || t.l & 1048576) && (t.ue !== _ && ft(t), t.ue = _, t.l &= -257) : Pe(e, be?.(t, t.m & 4)));
		}
		if (r === 3 || t.l & 128) {
			let e = jt;
			Mt(f = []), C(t), Mt(e);
		} else (t.pe !== null || t.ke !== null) && ln(t);
		t.l & 2097152 && (t.ue = _, t.l ^= h);
	}
	let v = t.m & 4, y = t.m & 2 && t.T?.U, b = !!(t.m & 1) && t.T?.se, x = t.T?.se?.has(t), S = !1, ee = !!(t.R & 8192) && !(t.T !== null && !t.T.Ve && (t.m & 1 || t.ue !== _ && !t.T.Ht && !(t.R & 1024))), te = K;
	K = t, t._ = null, t.de++;
	let ne = t.R & d;
	t.R = 4 | t.R & (32 | o), t.ie = N;
	let w = t.ue === _ ? t.le : t.ue, re = t.he, ie = !1, ae = !1, oe = G;
	G = !0;
	try {
		if (t.l & 64) w = t.X(w), t.T !== null && (t.T.Ee = null), t.Ie = !1;
		else {
			let e = t.T?.Ee, n = t.X(w), r = typeof n == "object" && !!n, i = t.T?.Ee !== e;
			w = i || !r ? n : Zt(t, n), !i && !r && (t.T !== null && (t.T.Ee = null), t.Ie = !1);
		}
		t.m === 0 && t.T === null || Qt(t, n);
	} catch (n) {
		let r = n instanceof e;
		if (r && t.Ie) Ht(t, n);
		else if ((r || !(S = qt(t, n, !0))) && (r && (J(t).fe = !0), W(t, r ? 1 : 2, n), r && x && !t.T?.Ee && U(t)), (r || S) && b) for (let e of b) e !== t && !(t.T?.se?.has(e) && (e.m & 1 || Vt(t, e))) && U(t, e);
	} finally {
		if (G = oe, ie = (t.R & a) !== 0, ae = !!(t.R & (m ? p || r || !(t.m & 1) ? 128 | s : 0 : 128)), t.R = t.R & (96 | i | s | c | l | u) | (n ? t.R & 256 : 0), K = te, f) for (let e of f) Gt(e);
		t.T !== null && (t.T.Ve = ee && !!(t.m & 1));
	}
	if (t.R & 64) {
		At(t), zt(t);
		return;
	}
	let se = !!t.T?.U || S;
	if (!se) {
		let e = t.ue === _, i = e ? t.le : t.ue, a = D ?? O, o = e && v && !r || !!t.T?.Te || !!(y && a) || !!g || !Ln(t, i, w);
		if (r && o && !(t.R & 262144 && !t.Ae && Object.is(t.ge, w)) && e && (t.Ae = !t.T?.U, n || R.enqueue(r, t.W ??= F.q.bind(null, t), null)), !se) {
			if (o) (n ? !(a !== null && (ae || cn(te)?.R & 128)) : r && t.ue === _) ? t.le = w : (t.ue = w, y && (t.T.Te = y), n && (Ke(t, a), t.m |= 4, be?.(t, !m && D))), t.o !== null && ft(t);
			else if (t.he != re) for (let e = t.o; e !== null; e = e.t) St(e.u, M);
		}
		if (!o && !t.T?.U && (y && Jt(t, y), b)) for (let e of b) e !== t && U(t, e);
		x && !(t.m & 5) && U(t);
	}
	if (n && ae && t.m & 1) {
		let e = D ?? O;
		e && !e.P && (r && be?.(t) === 2 || Ke(t, e));
	}
	t.T?.U || t.ue !== _ || r && t.Ae || (n || r === 3 ? V(t) : Ue(t)), (t.ue !== _ || t.T !== null && (t.T.me !== null || t.T.Le !== null) || t.m & 5 && (!n || t.m & 1)) && (t.l |= 128, lt(t)), ie && (z(t), P()), ne && Gt(t);
}
function nn(e) {
	if (!(e.R & 68)) {
		if (e.R & 1) for (let t = e.C; t; t = t.G) {
			let n = t.S;
			if (n.X && nn(n), e.R & 2) break;
		}
		(e.R & 2 || e.T?.U && e.ie < N && !e.T?.Ee) && q(e), e.R &= 376 | r | i | s | c | l | u;
	}
}
function rn(e, t) {
	let n = t?.transparent ?? !1, r = typeof t == "object" && !!t && "loadingValue" in t, i = {
		id: ae(t, n, K),
		l: (n ? 4 : 0) | !!t?.ownedWrite | (!K || t?.lazy ? 32 : 0) | (t?.sync ? 64 : 0) | (t?.ae ? 2 : 0) | (t?.xe ?? 0),
		ye: t?.equals ?? _n,
		ke: null,
		A: K?.A ?? v,
		be: 0,
		X: e,
		le: r ? t.loadingValue : void 0,
		he: 0,
		ve: void 0,
		We: null,
		C: null,
		_: null,
		de: 0,
		o: null,
		Ze: null,
		_parent: K,
		Ge: null,
		Me: null,
		pe: null,
		R: t?.lazy ? 512 : 0,
		m: r ? 0 : 4,
		ie: N,
		ue: _,
		we: -1,
		Ie: r,
		T: null
	};
	return t?.unobserved && (J(i).Ye = t.unobserved), hn(i, t), i;
}
function J(e) {
	return e.T ??= {
		Ee: null,
		Se: null,
		U: void 0,
		fe: void 0,
		se: void 0,
		Ye: void 0,
		De: void 0,
		me: null,
		Le: null,
		Re: null,
		Ve: !1,
		je: _,
		Be: -1,
		ce: 0,
		Ue: !1,
		I: 0,
		Te: null
	};
}
function an(e, t) {
	e.R |= 128, (t.m & 4 || e.i !== 1) && Pe(k(t), !e.i && e.m & 4 || be?.(e));
}
function on(e, t) {
	let n = De && e.l & 32768, r = fe && E !== null;
	if (!(n && je(e, t)) && !((!r || e.m & 4 && t.m & 1) && !n && (!(e.l & 1 << 23) || t.l & 1024))) {
		let i = k(t);
		if (r && E.over && A(E.over) === i && !n) return !1;
		if (!(!r && i === D && !n || sn(e, i))) return ct(e, i), (r || n) && ve(e, t), !0;
	}
	return an(e, t), !1;
}
function sn(e, t) {
	return (e.m & 4 || e.l & 1048576) && e.l & 256 && k(e) === t;
}
function cn(e) {
	return e !== null && e.Qe ? e.Ke : e;
}
function ln(e) {
	x(e);
	let t = J(e);
	t.Le = e.ke, t.me = e.pe, e.ke = null, e.pe = null, e.be = 0;
}
function un(e, t, n, r, i) {
	let a = i?.transparent ?? !1, o = {
		id: ae(i, a, K),
		l: r << 23 | (a ? 4 : 0) | !!i?.ownedWrite | (i?.sync ? 64 : 0) | (i?.xe ?? 0),
		ye: !1,
		ke: null,
		A: K?.A ?? v,
		be: 0,
		X: e,
		le: void 0,
		he: 0,
		ve: void 0,
		We: null,
		C: null,
		_: null,
		de: 0,
		o: null,
		Ze: null,
		_parent: K,
		Ge: null,
		Me: null,
		pe: null,
		R: 512,
		m: 4,
		ie: N,
		ue: _,
		we: -1,
		Ie: !1,
		Ae: !1,
		ge: void 0,
		qe: t,
		Je: n,
		ze: void 0,
		i: r,
		T: null
	};
	return i?.unobserved && (J(o).Ye = i.unobserved), hn(o, mn), o;
}
var dn = null;
function fn(e) {
	dn = e;
}
function pn(e) {
	return e.i ? dn : null;
}
var mn = { lazy: !0 };
function hn(e, t) {
	e.We = e;
	let n = K?.Qe ? K.Ke : K;
	K && ne(K, e), n && (e.he = n.he + 1), Me?.(e), !t?.lazy && q(e, !0);
}
function gn(e, t) {
	let n = {
		ye: t?.equals ?? _n,
		l: +!!t?.ownedWrite | (t?.ae ? 2 : 0),
		le: e,
		o: null,
		Ze: null,
		ie: N,
		ue: _,
		we: -1,
		T: null
	};
	return t?.unobserved && (J(n).Ye = t.unobserved), n;
}
function _n(e, t) {
	return e === t;
}
var vn = null;
function yn(e, t) {
	let n = G;
	G = !1;
	try {
		return e();
	} finally {
		G = n;
	}
}
var bn = 0;
function xn(e, t) {
	if (e.R & 512) e.R &= -513, q(e, !0);
	else if (e.R & 64 && e.l & 32) {
		let t = e._parent;
		if (t !== null) {
			if (t.R & 64) {
				e.l &= -33;
				return;
			}
			e.R & 32 || ne(t, e);
		}
		q(e, !0);
	}
}
function Sn(e, t) {
	return !t || e.ue === _ || t.l & 16;
}
var Cn = !1;
function wn() {
	Cn = !0;
}
function Tn(e) {
	return R.Y || e.ue === _ || e.l & 4194304 ? _ : e.l & 256 ? e.T.Be === N ? e.T.je : _ : e.le;
}
function En(e) {
	let t = e.T;
	t.Be !== N && (t.je = e.ue, t.Be = N, Cn = !0);
}
var Dn = [];
function On(e) {
	return e.R |= a, !0;
}
function kn() {
	if (Cn = !1, Dn.length !== 0) {
		for (let e of Dn) e.l &= ~g;
		Dn.length = 0;
	}
}
function An(e, t) {
	e.he >= M.Fe || e.R & 1 ? (wt(t), Ct(M), nn(e)) : t.l & 65536 && nn(e);
	let n = e.he;
	e._parent === t ? e.R |= f : n >= t.he && Dt(t, t.he = n + 1);
}
function jn(e) {
	let t = K;
	if (t?.Qe && (t = t.Ke), vn !== null) return vn(e, t);
	if (typeof e.X == "function" && xn(e), !e.X && e.T?.De === void 0 && (!Cn || e.ue === _) && !(e.l & 2048)) return t && (G && It(e, t), e.l & 256 && !(t.l & 16) && on(t, e)) || !t || e.ue === _ || t.l & 16 || e.ue === e.le && Object.is(e.ue, e.le) ? e.le : (Pn(t), e.ue);
	let n = !1, r;
	if (t && (G && (r = It(e, t), e.X && An(e, t)), e.l & 256 && !(e.l & 2048) && !(t.l & 16) && (e.m & 4 ? an(t, e) : n = on(t, e))), e.m & 1 && !n) {
		if (t) {
			if (!(t.l & 16) || e.m & 4) throw !G && e !== t && It(e, t), e.T?.U;
		} else if (e.m & 4) throw e.T?.U;
	}
	if (e.X && e.m & 2) {
		if (r && e.ie < N && !(e.R & 32)) return q(e), jn(e);
		throw !n && e.l & 2097152 && Nn(e, t), e.T?.U;
	}
	(n || !t) && Mn(e);
	let i = Nn(e, n ? null : t);
	return !t && typeof e.X == "function" && e.l & 32 && !(e.m & 1) && !e.o && (Pt.add(e), P()), i;
}
function Mn(e) {
	if (e.T?.Te) throw e.T.Te;
}
function Nn(t, n) {
	if (t.ue !== _ && t.m & 4 && (!n || n.l & 16)) {
		if (bn > 0) {
			let e = cn(K);
			if (e && t.l & 256 && sn(e, k(t))) return t.ue;
		}
		throw new e(null);
	}
	let r = n && Cn ? Tn(t) : _;
	if (r !== _) return On(n), r;
	if (Sn(t, n)) return t.le;
	if (Pn(n, t), t.l & 2097152) throw t.ue;
	return t.ue;
}
function Pn(e, t) {
	t?.m & 4 || (e.R |= s);
}
function Fn(e) {
	R.Y || e.l & 4194304 || (e.l |= g, Dn.push(e));
}
var In = null;
function Ln(t, n, r) {
	if (t.ye === _n) return n === r;
	try {
		return t.ye && t.ye(n, r);
	} catch (n) {
		if (!(n instanceof e)) return W(t, 2, n), !0;
	}
}
function Y(e, t) {
	In !== null && In(e);
	let n = e.ue === _ ? e.le : e.ue;
	if (typeof t == "function" && (t = t(n)), e.l & 256 && j(k(e)), !(e.m & 4 || e.T?.Te || !Ln(e, n, t))) return t;
	let r = e.ue !== _;
	return r ? e.l & 256 && !R.Y && En(e) : lt(e), e.ue = t, K !== null && Fn(e), e.X !== void 0 && (e.ie = N), r && e.we === ut || (ft(e), P()), t;
}
function Rn(e, t) {
	let n = e.l & 256 && !(e.R & 1024) && k(e) !== D;
	if (n && typeof t == "function") {
		let n = t(e.le);
		t = () => n;
	}
	return e.m & 2 && (e.T.Te = e.T.U, W(e, 0)), t = Y(e, t), e.l &= ~h, n ? (e.R = e.R & -2 | 2, xt(e, M), P()) : e.ue !== _ && (e.R |= r), t;
}
function X(e, t) {
	let n = K, r = G;
	K = e, G = !1;
	try {
		return t();
	} finally {
		K = n, G = r;
	}
}
// node_modules/@solidjs/signals/dist/prod/core/identities.js
var zn = null;
// node_modules/@solidjs/signals/dist/prod/core/effect.js
function Bn(e, t, n, r) {
	let i = un(e, t, n, r?.user ? 2 : 1, r);
	q(i, !0), r?.defer ? mt(i) : i.ue === _ && (i.T?.Re?.P || i.i === 2 || r?.schedule ? R.enqueue(i.i, Un.bind(null, i), i.T?.Re) : Un(i, 0));
}
function Vn() {
	let e = this.m, t = this.T?.U;
	if (e & 2) {
		if (R.notify(this, 1, 0), this.i === 2) {
			this.m & 2 && pt(this);
			return;
		}
		Hn(this, n(t));
	} else this.i === 2 ? e & 1 && this.Ae && !t?.source?.T?.Ve && (J(this).fe = !(this.Ae = !1)) : this.i === 1 && R.notify(this, 3, e, t);
}
function Hn(e, t, n) {
	if (!R.notify(e, 2, 2)) throw rt(t), t;
}
function Un(e, r) {
	if (!e.Ae || e.R & 64 || r && Ce?.(e) || r && Ae?.(e)) return;
	if (e.m & 2 && e.i === 2) {
		let t = n(e.T?.U);
		e.ge = e.le, e.Ae = !1;
		try {
			e.Je ? e.Je(t, () => {
				let t = e.ze;
				e.ze = void 0, t?.();
			}) : console.error(t);
		} catch (t) {
			Hn(e, t);
		}
		return;
	}
	let i = e.T?.U == null, a = e.ze;
	e.ze = void 0;
	try {
		a?.(), e.ze = e.qe(e.le, e.ge);
	} catch (n) {
		J(e).U = new t(e, n), e.m |= 2, Hn(e, n);
	} finally {
		e.ge = e.le, e.Ae = !1, i && V(e);
	}
}
F.q = Un, fn(Vn);
// node_modules/@solidjs/signals/dist/prod/store/types.js
var Wn = Symbol(0), Gn = Symbol(0), Kn = null;
// node_modules/@solidjs/signals/dist/prod/signals.js
function Z(e) {
	let t = jn.bind(null, e);
	return t[y] = e, t;
}
function qn(e, t) {
	if (typeof e == "function") {
		let n = rn(e, t);
		return n.l &= -33, [Z(n), Rn.bind(null, n)];
	}
	let n = gn(e, t);
	return zn !== null && zn(n), [Z(n), Y.bind(null, n)];
}
function Jn(e, t, n) {
	Bn(e, t, void 0, n);
}
// node_modules/@solidjs/signals/dist/prod/map.js
function Yn(e, t, n) {
	let r = typeof n?.keyed == "function" ? n.keyed : void 0, i = t.length > 1, a = t, o = {
		H: ue(),
		it: 0,
		st: e,
		ot: [],
		ft: a,
		ht: [],
		ln: [],
		Xe: r,
		ct: r || n?.keyed === !1 ? [] : void 0,
		lt: i && n?.keyed !== !1 ? [] : void 0,
		ut: n?.keyed === !1,
		L: n?.fallback
	}, s = rn(nr.bind(o), void 0);
	return s.l &= -33, Z(s);
}
var Xn = { ownedWrite: !0 };
function Zn(e, t, n, r) {
	let i = e.ot, a = e.it - 1, o = [], s = [], c = [], l = 256, u = r, d = r;
	for (; u <= a && d <= n - 1;) {
		let e = i[u], r = t[d];
		if (e === r) {
			let e = u;
			do
				d++;
			while (++u <= a && d < n && i[u] === t[d]);
			c.push(e, d - u + e, u - e);
			continue;
		}
		let f = -1, p = Math.min(32 - o.length, a - u, l);
		for (let e = 1; e <= p; e++) if (i[u + e] === r) {
			f = e;
			break;
		}
		l -= f === -1 ? p : f;
		let m = -1;
		p = Math.min(32 - s.length, n - 1 - d, l);
		for (let n = 1; n <= p; n++) if (t[d + n] === e) {
			m = n;
			break;
		}
		if (l -= m === -1 ? p : m, f !== -1 && (m === -1 || f <= m)) for (; f-- > 0;) o.push(u++);
		else if (m !== -1) for (; m-- > 0;) s.push(d++);
		else {
			if (l <= 0 || o.length === 32 || s.length === 32) return !1;
			o.push(u++), s.push(d++);
		}
	}
	for (; u <= a; u++) {
		if (o.length === 32) return !1;
		o.push(u);
	}
	for (; d <= n - 1; d++) {
		if (s.length === 32) return !1;
		s.push(d);
	}
	return Qn(e, t, n, r, o, s, c);
}
function Qn(e, t, n, r, i, a, o) {
	let s = e.ot, c, l, u;
	if (a.length !== 0) for (u = Array(i.length), l = 0; l < a.length; l++) {
		let e = -1;
		for (c = 0; c < i.length; c++) if (!u[c] && s[i[c]] === t[a[l]]) {
			e = c;
			break;
		}
		if (e === -1) return !1;
		u[e] = !0, a[l] = a[l] << 6 | e;
	}
	for (c = 0; c < i.length; c++) {
		let e = s[i[c]];
		if (e === void 0) return !1;
		for (l = r - 1; (l = s.indexOf(e, l + 1)) !== -1;) if (!i.includes(l)) return !1;
	}
	let d = e.ht, f = e.ln, p = d.slice(0, n), m = f.slice(0, n);
	for (let e = 0; e < o.length; e += 3) {
		let t = o[e], n = o[e + 1];
		if (t !== n) for (let r = 0; r < o[e + 2]; r++) p[n + r] = d[t + r], m[n + r] = f[t + r];
	}
	for (l = 0; l < a.length; l++) {
		let e = a[l] >> 6, t = i[a[l] & 63];
		p[e] = d[t], m[e] = f[t];
	}
	for (e.ht = p, e.ln = m, e.it = n, e.ot = t, c = 0; c < i.length; c++) u !== void 0 && u[c] || f[i[c]].dispose();
	return !0;
}
function $n(e, t, n, r, i, a, o, s, c) {
	let l = e.Xe, u = e.ot, d = e.ln, f = [], p = n;
	for (let m = n; m <= i; p++, m++) {
		let i = l ? l(t[m]) : t[m];
		for (; p <= r && (l ? l(u[p]) : u[p]) !== i;) f.push(d[p++]);
		if (p > r) return o.fill(void 0), null;
		a[m] = e.ht[p], o[m - n] = d[p], s && (s[m - n] = e.ct[p]), c && (c[m - n] = e.lt[p]);
	}
	for (; p <= r; p++) f.push(d[p]);
	return f;
}
function er(e, t, n, r, i, a, o, s, c) {
	let l = e.ln, u = e.ct, d = e.lt, f = e.it, p = n - f, m, h;
	if (p > 0) for (l.length = n, u && (u.length = n), d && (d.length = n), m = f - 1, h = n - 1; m > i; m--, h--) l[h] = l[m], u && (u[h] = u[m]), d && (d[h] = d[m]);
	else if (p < 0) {
		for (m = i + 1, h = a + 1; m < f; m++, h++) l[h] = l[m], u && (u[h] = u[m]), d && (d[h] = d[m]);
		l.length = n, u && (u.length = n), d && (d.length = n);
	}
	for (h = r; h <= a; h++) l[h] = o[h - r], u && tr(u[h] = s[h - r], t[h]), d && Y(d[h] = c[h - r], h);
	for (h = a + 1; h < n; h++) u && tr(u[h], t[h]), d && p !== 0 && Y(d[h], h);
}
var tr = (e, t) => e.le === t && e.ue === _ || Y(e, t);
function nr() {
	this.H.Ke = se();
	let e = this.st() || [];
	e[Wn], e = Kn?.(e[Gn]) ?? e;
	let t = e.length;
	return X(this.H, rr.bind(this, e, t)), this.ht;
}
function rr(e, t) {
	let n = e.slice(0), r, i, a, o, s, c = this.ct ? this.ut ? () => (o[a] = gn(n[i], Xn), this.ft(Z(o[a]), i)) : () => (o[a] = gn(n[i], Xn), s && (s[a] = gn(i, Xn)), this.ft(Z(o[a]), s ? Z(s[a]) : void 0)) : this.lt ? () => {
		let e = n[i];
		return s[a] = gn(i, Xn), this.ft(e, Z(s[a]));
	} : () => {
		let e = n[i];
		return this.ft(e);
	};
	if (t === 0) this.it !== 0 && (this.H.dispose(!1), this.ln = [], this.ot = [], this.ht = [], this.it = 0, this.ct &&= [], this.lt &&= []), this.L && !this.ht.length && (this.ln[0]?.dispose(), this.ht[0] = X(this.ln[0] = ue(), this.L));
	else if (this.it === 0) {
		let e = Array(t), l = Array(t);
		o = this.ct && Array(t), s = this.lt && Array(t);
		try {
			for (i = 0; i < t; i++) a = i, e[i] = X(l[i] = ue(), c);
		} catch (e) {
			for (r = 0; r <= i; r++) l[r]?.dispose();
			throw e;
		}
		this.ln[0] && this.ln[0].dispose(), this.ht = e, this.ln = l, o && (this.ct = o), s && (this.lt = s), this.ot = n, this.it = t;
	} else {
		let e, l, u, d, f, p, m, h, g;
		for (e = 0, l = Math.min(this.it, t); e < l && (this.ot[e] === n[e] || this.ct && ir(this.Xe, this.ot[e], n[e])); e++) this.ct && tr(this.ct[e], n[e]);
		for (l = this.it - 1, u = t - 1; l >= e && u >= e && (this.ot[l] === n[u] || this.ct && ir(this.Xe, this.ot[l], n[u])); l--, u--);
		if (e === t && this.it === t) {
			this.ot = n;
			return;
		}
		if (t <= this.it && l - e > 64 && this.ct === void 0 && this.lt === void 0) {
			let r = e + (u - e >> 1), i = n[r], a = Math.min(l, r + 32), o = Math.max(e, r - 32);
			for (; o <= a && this.ot[o] !== i;) o++;
			if (o <= a && Zn(this, n, t, e)) return;
		}
		let _ = t - this.it, v = u - e + 1, y = Array(t), b = Array(v);
		o = this.ct ? Array(v) : void 0, s = this.lt ? Array(v) : void 0;
		let x = _ < 0 ? $n(this, n, e, l, u, y, b, o, s) : null;
		if (x !== null) x.length !== 0 && (h = x);
		else {
			for (p = /* @__PURE__ */ new Map(), m = Array(v), i = u; i >= e; i--) d = n[i], f = this.Xe ? this.Xe(d) : d, r = p.get(f), m[i - e] = r === void 0 ? -1 : r, p.set(f, i);
			for (r = e; r <= l; r++) d = this.ot[r], f = this.Xe ? this.Xe(d) : d, i = p.get(f), i !== void 0 && i !== -1 ? (y[i] = this.ht[r], b[i - e] = this.ln[r], o && (o[i - e] = this.ct[r]), s && (s[i - e] = this.lt[r]), i = m[i - e], p.set(f, i)) : (h ??= []).push(this.ln[r]);
			try {
				for (i = e; i <= u; i++) b[i - e] === void 0 && ((g ??= []).push(b[i - e] = ue()), a = i - e, y[i] = X(b[i - e], c));
			} catch (e) {
				if (g) for (r = 0; r < g.length; r++) g[r].dispose();
				throw e;
			}
		}
		for (r = 0; r < e; r++) y[r] = this.ht[r];
		for (i = u + 1; i < t; i++) y[i] = this.ht[i - _];
		if (er(this, n, t, e, l, u, b, o, s), this.ht = y, this.it = t, this.ot = n, h) for (r = 0; r < h.length; r++) h[r].dispose();
	}
}
function ir(e, t, n) {
	return !e || e(t) === e(n);
}
// node_modules/@solidjs/signals/dist/prod/flatten.js
function ar(e, t) {
	if (typeof e == "function" && !e.length) {
		if (t?.doNotUnwrap) return e;
		do
			e = e();
		while (typeof e == "function" && !e.length);
	}
	if (!t?.skipNonRendered || e != null && e !== !0 && e !== !1 && e !== "") {
		if (Array.isArray(e)) {
			let n = [];
			return or(e, n, t) ? () => {
				let e = [];
				return or(n, e, {
					...t,
					doNotUnwrap: !1
				}), e;
			} : n;
		}
		return e;
	}
}
function or(t, n = [], r) {
	let i = null, a = !1;
	for (let o = 0; o < t.length; o++) try {
		let e = t[o];
		if (typeof e == "function" && !e.length) {
			if (r?.doNotUnwrap) {
				n.push(e), a = !0;
				continue;
			}
			do
				e = e();
			while (typeof e == "function" && !e.length);
		}
		Array.isArray(e) ? a = or(e, n, r) || a : r?.skipNonRendered && (e == null || e === !0 || e === !1 || e === "") || n.push(e);
	} catch (t) {
		if (!(t instanceof e)) throw t;
		i = t;
	}
	if (i) throw i;
	return a;
}
// node_modules/solid-js/dist/solid.js
var sr = {
	hydrating: !1,
	registry: void 0,
	done: !1
}, cr = qn, lr = de, ur = Jn;
function dr(e, t, n, r) {
	return yn(() => e(t || {}));
}
function fr(e) {
	let t = "fallback" in e ? {
		keyed: e.keyed,
		fallback: () => e.fallback
	} : { keyed: e.keyed }, n = se(), r, i = () => X(n, () => Yn(() => e.each, e.children, t));
	return sr.hydrating && (r = i()), () => (r ??= i())();
}
// node_modules/solid-js/dist/internal.js
var pr = sr, Q = /*#__PURE__*/ Symbol("slot"), mr = /*#__PURE__*/ Symbol("index"), hr = {
	transparent: !0,
	sync: !0
};
function gr(e, t, n) {
	ur(e, t, n ? {
		sync: !0,
		...n,
		transparent: !n.scope
	} : hr);
}
function _r(e, t, n, r) {
	let i = n.length, a = t.length, o = i, s = 0, c = 0, l, u, d, f;
	for (; s < a && t[s] === n[c];) s++, c++;
	if (s === a && c === o) return;
	let p = e.moveBefore && e.isConnected, m = r || e, h = (t, n) => {
		p && t.isConnected ? e.moveBefore(t, n) : e.insertBefore(t, n), (r || t[Q]) && (t[Q] = m);
	};
	if (!a) {
		for (let e of n) h(e, r);
		return;
	}
	let g = (t) => t && t.parentNode === e && (!(t = t[Q]) || t === m), _ = (t) => {
		for (; t < i && !g(n[t]);) t++;
		return n[t] || (u && u.parentNode !== e ? r || null : u);
	};
	for (u = g(f = t[a - 1]) ? f.nextSibling : r || null; s < a || c < o;) if (t[s] === n[c]) s++, c++;
	else {
		for (; a > s && o > c && t[a - 1] === n[o - 1];) a--, o--;
		if (a === s) for (f = _(o); c < o;) h(n[c++], f);
		else if (!g(f = t[s])) s++;
		else if (n[c] === t[a - 1] && (f === n[o - 1] || !l && f === n[c + 1] && t[s + 1] === n[c + 2])) do
			h(t[--a], f), c++;
		while (s < a - 1 && c < o && f === n[o - 1] && n[c] === t[a - 1]);
		else if (c < o && f === n[o - 1] && t[s + 1] !== n[o - 2] && g(n[c]) && g(t[a - 1])) h(f, _(o)), s++, o--;
		else {
			if (!l) for (l = 1, d = c; d < o;) n[d][mr] = d++;
			if ((d = f[mr]) >= 0 && n[d] === f) {
				if (c < d && d < o) {
					let i = s, l = 1;
					for (; ++i < a && i < o && t[i] === n[d + l];) l++;
					if (l > d - c) for (; c < d;) h(n[c++], f);
					else {
						let t = n[c++];
						s++, p ? h(t, f) : e.replaceChild(t, f), (r || t[Q]) && (t[Q] = m);
					}
				} else s++;
			} else f.remove(), s++;
		}
	}
}
var vr = "_$$", yr = "_$SOLID_EVENT_OWNER", br = {}, xr = /* @__PURE__ */ new Set(), Sr = /* @__PURE__ */ new Map();
function Cr(e, t, n, r = {}) {
	let i;
	Er(t);
	try {
		lr((a) => {
			i = a, r.onError && (se()[tt] = r.onError);
			let o = e();
			t === document ? gr(() => ar(o), () => {}) : Vr(t, () => o, t.firstChild ? null : void 0, n, {
				...r.insertOptions,
				schedule: !0
			});
		}, { id: r.renderId }), vt();
	} catch (e) {
		throw i && i(), Dr(t), e;
	}
	return () => {
		i(), Dr(t), t.textContent = "";
	};
}
function wr(e, t, n) {
	let r = document.createElement("template");
	r.innerHTML = e;
	let i = r.content.firstChild;
	return n === 2 ? i.firstChild : i;
}
function Tr(e, t) {
	let n;
	return (r) => (n ||= wr(e, r, t), t === 1 ? document.importNode(n, !0) : n.cloneNode(!0));
}
function Er(e) {
	Or(e, e);
}
function Dr(e) {
	kr(e, e);
}
function Or(e, t = e) {
	if (!e || !t) return;
	let n = Sr.get(e);
	n || Sr.set(e, n = {
		owners: /* @__PURE__ */ new Map(),
		handlers: /* @__PURE__ */ new Map()
	}), n.owners.set(t, (n.owners.get(t) || 0) + 1), xr.forEach((t) => jr(t, e, n));
}
function kr(e, t = e) {
	let n = Sr.get(e);
	if (!n) return;
	let r = n.owners.get(t);
	r > 1 ? n.owners.set(t, r - 1) : n.owners.delete(t), n.owners.size || (n.handlers.forEach((t, n) => {
		e.removeEventListener(n, Ar, !0), e.removeEventListener(n, t);
	}), Sr.delete(e));
}
function Ar(e) {
	delete e[yr];
}
function jr(e, t, n) {
	if (n.handlers.has(e)) return;
	let r = (e) => Wr(e, t, n);
	n.handlers.set(e, r), t.addEventListener(e, Ar, !0), t.addEventListener(e, r);
}
var Mr = (e) => e._$host || e.parentNode || e.host;
function Nr(e, t) {
	let n = 0;
	for (; e;) {
		if (t.owners.has(e)) return {
			owner: e,
			distance: n
		};
		n++, e = Mr(e);
	}
}
var Pr = null, Fr = [];
function Ir(e, t) {
	for (let n = 0; n < e.length; n++) e[n](t);
}
function Lr(e, t) {
	Pr !== null && e._$claimed && Fr.some((e) => e.includes(t.slice(t.indexOf(":") + 1))) && Ir(Pr, e);
}
function Rr(e, t, n) {
	if (Hr(e)) return;
	let r = t === "multiple" && e.localName === "select";
	if (n == null || n === !1) e.removeAttribute(t);
	else if (e.setAttribute(t, n === !0 ? "" : n), r && !e._$multiple) {
		let t = e.options;
		for (let e = 0; e < t.length; e++) t[e].defaultSelected && (t[e].selected = !0);
	}
	r && (e._$multiple = !0), Lr(e, t);
}
var zr = { scope: !0 }, $ = null, Br = null;
function Vr(e, t, n, r, i) {
	let a = n !== void 0;
	if (a && !r && (r = []), $ !== null && (r = $.claimInitial(e, a, r)), typeof t != "function" && (t = Kr(t, r, a, !0), typeof t != "function")) {
		Gr(e, t, r, n), Br !== null && i && i.host && Br(t, i.host);
		return;
	}
	if (a && r.length === 0) {
		let t = document.createTextNode("");
		e.insertBefore(t, n), r = [t];
	}
	let o = !1;
	gr(() => {
		$ !== null && (r = $.reclaimRegion(r, e, n));
		let s = Kr(t(), r, a, !0), c = o;
		return o = !0, typeof s == "function" ? (gr(() => ($ !== null && (r = $.reclaimRegion(r, e, n)), Kr(s, r, a)), (t) => {
			r = Gr(e, t, r, n), Br !== null && i && i.host && Br(r, i.host);
		}, c && !(i && i.schedule) ? {
			...i,
			schedule: !0
		} : i), br) : s;
	}, (t) => {
		t !== br && (r = Gr(e, t, r, n), Br !== null && i && i.host && Br(r, i.host));
	}, t.$s ? i ? {
		...i,
		scope: !0
	} : zr : i);
}
function Hr(e) {
	return !pr.hydrating || pr.isClaiming && !pr.isClaiming() ? !1 : !e || e.isConnected ? !0 : Ur !== null && Ur.claimed(e);
}
var Ur = null;
function Wr(e, t, n) {
	if ($ !== null && $.dedupEvent(e)) return;
	let r = e[yr], i;
	if (r) {
		if (r === !0 || r === t || !t.contains(r)) return;
		i = r;
	}
	let a = n.owners.size === 1 && n.owners.has(t) ? t : Nr(e.target, n)?.owner;
	if (!a || a === i) return;
	e[yr] = a;
	let o = i || e.target, s = vr + e.type, c = (t, n) => Object.defineProperty(e, t, {
		configurable: !0,
		value: n
	}), l = () => {
		let t = o[s];
		if (t && !o.disabled) {
			c("currentTarget", o);
			let n = o[`${s}Data`];
			if (n === void 0 ? typeof t == "function" ? t.call(o, e) : t.handleEvent(e) : t.call(o, n, e), e.cancelBubble) return;
		}
		return o.host && typeof o.host != "string" && !o.host._$host && o.contains(e.target) && c("target", o.host), !0;
	}, u = () => o === a || o.parentNode === a, d = () => {
		for (; o && l() && !u();) o = Mr(o);
	};
	if (i) i === e.target && (o = Mr(i)), o && o !== a && d();
	else if (e.composedPath) {
		let t = e.composedPath();
		if (t.length) {
			c("target", t[0]);
			for (let e = 0; e < t.length && (o = t[e], l()); e++) {
				if (o._$host) {
					o = o._$host, d();
					break;
				}
				if (u()) break;
			}
		} else d();
	} else d();
	delete e.target, delete e.currentTarget;
}
function Gr(e, t, n, r) {
	if ($ !== null && Hr(e)) {
		if (t && t !== n) {
			let e = Array.isArray(t);
			for (let r of e ? t : [t]) if (r && r.nodeType) {
				if (!Hr(r)) return n;
			} else if (e && (typeof r == "string" || typeof r == "number")) return n;
		}
		return t;
	}
	if (t === n) return t;
	if ($ !== null && pr.hydrating && t && t.length !== 0) {
		let r = [].concat(n ?? []);
		if ([].concat(t).every((t) => (t === r[0] && r.shift(), t?.parentNode === e)) && !r.length) return t;
	}
	let i = typeof t;
	if (i === "string" || i === "number") {
		let r = typeof n;
		r === "string" || r === "number" ? e.firstChild.data = t : qr(e, n) ? e.textContent = t : (Jr(e, n), e.insertBefore(document.createTextNode(t), e.firstChild));
	} else if (t === void 0) Yr(e, n, r);
	else if (t.nodeType) Array.isArray(n) ? Yr(e, n, r ?? null, t) : n != null && n.nodeType ? n.parentNode === e ? e.replaceChild(t, n) : e.appendChild(t) : n != null && e.firstChild ? e.replaceChild(t, e.firstChild) : e.appendChild(t), (r || t[Q]) && (t[Q] = r || e);
	else if (Array.isArray(t)) {
		let i = Array.isArray(n);
		for (let e = 0, r = t.length; e < r; e++) {
			let r = t[e], a = typeof r;
			if (a === "string" || a === "number") {
				let a = i ? n[e] : void 0;
				if (a && a.nodeType === 3) {
					let n = a._$d;
					n !== r && (n !== void 0 || a.data !== "" + r) && (a.data = a._$d = r), t[e] = a;
				} else t[e] = document.createTextNode(r);
			}
		}
		t.length === 0 ? Yr(e, n, r) : i ? _r(e, n, t, r) : (n != null && Yr(e, n), _r(e, [], t));
	}
	return t;
}
function Kr(e, t, n, r) {
	if (e = ar(e, {
		skipNonRendered: !0,
		doNotUnwrap: r
	}), r && typeof e == "function") return e;
	if (n && !Array.isArray(e) && (e = [e ?? ""]), $ !== null && pr.hydrating && Array.isArray(e)) for (let n = 0, r = e.length; n < r; n++) {
		let r = e[n], i = t && t[n], a = typeof r;
		(a === "string" || a === "number") && i && i.nodeType === 3 && Hr(i) && (e[n] = i);
	}
	return e;
}
function qr(e, t) {
	if (t == null) return !0;
	if (Array.isArray(t)) return t.length ? e.firstChild === t[0] && e.lastChild === t[t.length - 1] : e.firstChild === null;
	if (t === "") return e.firstChild === null;
	if (t.nodeType) return e.firstChild === t && e.lastChild === t;
	let n = e.firstChild;
	return n !== null && n.nodeType === 3 && e.lastChild === n;
}
function Jr(e, t) {
	if (Array.isArray(t)) for (let n = 0; n < t.length; n++) {
		let r = t[n];
		r.parentNode === e && r.remove();
	}
	else if (t.nodeType) t.parentNode === e && t.remove();
	else {
		let t = e.firstChild;
		t && t.nodeType === 3 && t.remove();
	}
}
function Yr(e, t, n, r) {
	if (n === void 0) return qr(e, t) ? e.textContent = "" : Jr(e, t);
	if (t.length) {
		let i = !1;
		for (let a = t.length - 1; a >= 0; a--) {
			let o = t[a];
			if (r !== o) {
				let t = o[Q], s = o.parentNode === e && (!t || t === (n || e));
				r && !i && !a ? s ? e.replaceChild(r, o) : e.insertBefore(r, n) : s && o.remove();
			} else i = !0;
		}
	} else r && e.insertBefore(r, n);
	r && (n || r[Q]) && (r[Q] = n || e);
}
// benchmarks/framework-comparison/src/solid-fixture.tsx
var Xr = /* @__PURE__ */ Tr("<li>"), Zr = /* @__PURE__ */ Tr("<ul>");
function Qr(e, t) {
	let [n, r] = cr([]), i = (e) => (() => {
		var t = Xr();
		return Vr(t, () => e().label), gr(() => ({
			e: e().id,
			t: e().selected ? "true" : void 0
		}), ({ e, t: n }, r) => {
			e !== r?.e && Rr(t, "data-row", e), n !== r?.t && Rr(t, "aria-selected", n);
		}), t;
	})();
	return {
		setRows(e) {
			r(e);
		},
		dispose: Cr(() => t ? (() => {
			var e = Zr();
			return Vr(e, dr(fr, {
				get each() {
					return n();
				},
				keyed: (e) => e.id,
				children: (e) => i(e)
			})), e;
		})() : (() => {
			var e = Zr();
			return Vr(e, dr(fr, {
				get each() {
					return n();
				},
				keyed: !1,
				children: (e) => i(e)
			})), e;
		})(), e)
	};
}
// benchmarks/framework-comparison/src/solid-unkeyed-entry.tsx
window.mountComparisonApp = (e) => Qr(e, !1);
