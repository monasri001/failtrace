"""
FailTrace ML Model Accuracy Report
Run from the failtrace/ project root:
    python scripts/model_accuracy_report.py
"""

from __future__ import annotations

import sys
import time
import warnings
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
from sklearn.metrics import accuracy_score, classification_report, f1_score
from sklearn.model_selection import StratifiedKFold, cross_val_score

warnings.filterwarnings("ignore")

# ── Paths ──────────────────────────────────────────────────────────────────
ROOT  = Path(__file__).resolve().parent.parent
DATA  = ROOT / "data"
MODEL = ROOT / "models"

# ── ANSI colours (ASCII-safe labels only) ─────────────────────────────────
G  = "\033[92m"   # green
Y  = "\033[93m"   # yellow
R  = "\033[91m"   # red
C  = "\033[96m"   # cyan
B  = "\033[1m"    # bold
RS = "\033[0m"    # reset

DIV = C + "=" * 70 + RS
SEP = C + "-" * 70 + RS


def pct_col(v: float) -> str:
    s = f"{v * 100:.2f}%"
    if v >= 0.90: return G + B + s + RS
    if v >= 0.75: return Y + s + RS
    return R + s + RS


def num_col(v: float) -> str:
    if v >= 90: return G + B + f"{v:.2f}" + RS
    if v >= 75: return Y + f"{v:.2f}" + RS
    return R + f"{v:.2f}" + RS


# ── Load .pkl artefacts ────────────────────────────────────────────────────
def load_artefacts() -> dict:
    print(f"\n{B}{C}[1/5] Loading model artefacts from {MODEL}{RS}")
    names = [
        "clf_replay", "clf_reason", "clf_action",
        "le_event_type", "le_priority", "le_http_status", "le_response_category",
    ]
    art = {}
    for name in names:
        path = MODEL / f"{name}.pkl"
        if not path.exists():
            print(f"  MISSING: {path}  -- re-run training first.")
            sys.exit(1)
        art[name] = joblib.load(path)
        print(f"  {G}OK{RS}  {name}.pkl   ({path.stat().st_size / 1024:.1f} KB)")
    return art


# ── Feature matrix (mirrors ml_logic._prepare_features) ───────────────────
def build_X(events_df, attempts_df, endpoints_df, art) -> tuple[pd.DataFrame, list[str]]:
    le_evt  = art["le_event_type"]
    le_prio = art["le_priority"]
    le_sts  = art["le_http_status"]
    le_rc   = art["le_response_category"]

    agg = attempts_df.groupby("event_id").agg(
        attempt_number       =("attempt_number",       "max"),
        http_status          =("http_status",          lambda x: list(x)[-1] if len(x) else 0),
        response_time_ms     =("response_time_ms",     "mean"),
        response_body_category=("response_body_category", lambda x: list(x)[-1] if len(x) else "none"),
        timeout              =("timeout",              "sum"),
        signature_valid      =("signature_valid",      "all"),
    ).reset_index()

    ev_ep = attempts_df[["event_id", "endpoint_id"]].drop_duplicates()
    df = events_df.merge(agg, on="event_id", how="left")
    df = df.merge(ev_ep, on="event_id", how="left")
    df = df.merge(endpoints_df, on="endpoint_id", how="left")

    fills = {
        "payload_size_kb": 0, "response_time_ms": 0, "attempt_number": 0,
        "http_status": 0, "response_body_category": "none",
        "timeout": 0, "signature_valid": True,
    }
    for col, val in fills.items():
        if col in df.columns:
            df[col] = df[col].fillna(val)

    for col in ["avg_success_rate", "rate_limit_per_minute"]:
        df[col] = df[col].fillna(df[col].mean()) if col in df.columns else 0

    def safe_enc(le, series):
        classes = set(le.classes_)
        return series.apply(lambda x: le.transform([x])[0] if x in classes else 0)

    df["event_type_encoded"]        = safe_enc(le_evt,  df["event_type"].astype(str))
    df["priority_encoded"]          = safe_enc(le_prio, df["priority"].astype(str))
    df["http_status_encoded"]       = safe_enc(le_sts,  df["http_status"].astype(str))
    df["response_category_encoded"] = safe_enc(le_rc,   df["response_body_category"].astype(str))

    feat_cols = [
        "payload_size_kb", "attempt_number", "response_time_ms", "timeout",
        "signature_valid", "event_type_encoded", "priority_encoded",
        "http_status_encoded", "response_category_encoded",
        "avg_success_rate", "rate_limit_per_minute",
    ]
    return df, feat_cols


# ── Evaluate one classifier ────────────────────────────────────────────────
def evaluate(clf, X, y, label: str, cv: int = 5) -> dict:
    print(f"\n{SEP}")
    print(f"  {B}{C}{label}{RS}")
    print(SEP)

    t0 = time.time()

    y_pred     = clf.predict(X)
    train_acc  = accuracy_score(y, y_pred)
    train_f1   = f1_score(y, y_pred, average="weighted", zero_division=0)

    print(f"  Running {cv}-fold cross-validation ...")
    skf    = StratifiedKFold(n_splits=cv, shuffle=True, random_state=42)
    cv_acc = cross_val_score(clf, X, y, cv=skf, scoring="accuracy",   n_jobs=-1)
    cv_f1  = cross_val_score(clf, X, y, cv=skf, scoring="f1_weighted",n_jobs=-1)
    elapsed = time.time() - t0

    # Metrics table
    print(f"\n  {'Metric':<38} {'Value':>12}")
    print(f"  {'-'*50}")
    print(f"  {'Training Accuracy':<38} {pct_col(train_acc):>12}")
    print(f"  {'Training F1  (weighted)':<38} {pct_col(train_f1):>12}")
    print(f"  {'CV Accuracy  mean +/- std':<38}  {pct_col(cv_acc.mean())} +/- {cv_acc.std():.4f}")
    print(f"  {'CV F1        mean +/- std':<38}  {pct_col(cv_f1.mean())} +/- {cv_f1.std():.4f}")
    print(f"  {'Classes':<38} {len(clf.classes_):>12}")
    print(f"  {'Estimators':<38} {clf.n_estimators:>12}")
    print(f"  {'Time':<38} {elapsed:>11.2f}s")

    # Feature importance
    imp   = pd.Series(clf.feature_importances_, index=X.columns).nlargest(5)
    print(f"\n  {B}Top-5 Feature Importances:{RS}")
    for feat, score in imp.items():
        bar = "|" * int(score * 50)
        print(f"    {feat:<38} {score:.4f}  {C}{bar}{RS}")

    # Per-class report
    report = classification_report(y, y_pred, zero_division=0, output_dict=True)
    print(f"\n  {B}Per-class Breakdown:{RS}")
    print(f"  {'Class':<30} {'Precision':>10} {'Recall':>8} {'F1':>8} {'Support':>9}")
    print(f"  {'-'*65}")
    for cls, vals in report.items():
        if cls in ("accuracy", "macro avg", "weighted avg"):
            continue
        print(
            f"  {str(cls):<30}"
            f" {pct_col(vals['precision']):>10}"
            f" {pct_col(vals['recall']):>8}"
            f" {pct_col(vals['f1-score']):>8}"
            f" {int(vals['support']):>9}"
        )

    return {
        "label":       label,
        "train_acc":   train_acc,
        "train_f1":    train_f1,
        "cv_acc_mean": cv_acc.mean(),
        "cv_acc_std":  cv_acc.std(),
        "cv_f1_mean":  cv_f1.mean(),
        "cv_f1_std":   cv_f1.std(),
    }


# ── Endpoint health distribution ───────────────────────────────────────────
def endpoint_health_report(attempts_df: pd.DataFrame):
    print(f"\n{SEP}")
    print(f"  {B}{C}Endpoint Health Score Distribution{RS}")
    print(SEP)

    stats = attempts_df.groupby("endpoint_id").apply(
        lambda x: pd.Series({
            "success_rate":    (x["http_status"] == 200).mean(),
            "timeout_rate":    x["timeout"].mean(),
            "error_rate":      (x["http_status"] >= 500).mean(),
            "rate_limit_rate": (x["http_status"] == 429).mean(),
        })
    ).reset_index()

    stats["health"] = (
        100
        - stats["timeout_rate"]   * 40
        - stats["error_rate"]     * 50
        - stats["rate_limit_rate"]* 20
    ) * (0.5 + 0.5 * stats["success_rate"])
    stats["health"] = stats["health"].clip(0, 100).round(2)

    h = stats["health"]
    print(f"\n  {'Stat':<40} {'Value':>12}")
    print(f"  {'-'*52}")
    print(f"  {'Total endpoints':<40} {len(stats):>12}")
    print(f"  {'Mean health score':<40} {num_col(h.mean()):>12}")
    print(f"  {'Median health score':<40} {num_col(h.median()):>12}")
    print(f"  {'Min health score':<40} {num_col(h.min()):>12}")
    print(f"  {'Max health score':<40} {num_col(h.max()):>12}")
    print(f"  {'Endpoints >= 80  (healthy)':<40} {(h >= 80).sum():>12}")
    print(f"  {'Endpoints 50-79  (at risk)':<40} {((h >= 50) & (h < 80)).sum():>12}")
    print(f"  {'Endpoints < 50   (critical)':<40} {(h < 50).sum():>12}")


# ── Summary table ──────────────────────────────────────────────────────────
def print_summary(results: list[dict]):
    print(f"\n{DIV}")
    print(f"  {B}{C}OVERALL SUMMARY{RS}")
    print(DIV)
    print(f"\n  {'Model':<38} {'Train Acc':>10} {'CV Acc':>10} {'CV F1':>10}")
    print(f"  {'-'*68}")
    for r in results:
        print(
            f"  {r['label']:<38}"
            f" {pct_col(r['train_acc']):>10}"
            f" {pct_col(r['cv_acc_mean']):>10}"
            f" {pct_col(r['cv_f1_mean']):>10}"
        )
    avg = float(np.mean([r["cv_acc_mean"] for r in results]))
    print(f"\n  {B}Average CV Accuracy across all 3 models: {pct_col(avg)}{RS}\n")


# ── Entry point ────────────────────────────────────────────────────────────
def main():
    print(f"\n{DIV}")
    print(f"  {B}{C}FailTrace  --  ML Model Accuracy Report{RS}")
    print(DIV)

    # 1. Artefacts
    art = load_artefacts()

    # 2. Load CSVs
    print(f"\n{B}{C}[2/5] Loading datasets ...{RS}")
    events_df    = pd.read_csv(DATA / "webhook_events.csv")
    attempts_df  = pd.read_csv(DATA / "delivery_attempts.csv")
    endpoints_df = pd.read_csv(DATA / "endpoints.csv")
    labels_df    = pd.read_csv(DATA / "labels_train.csv")
    print(f"  Events      : {len(events_df):>8,} rows")
    print(f"  Attempts    : {len(attempts_df):>8,} rows")
    print(f"  Endpoints   : {len(endpoints_df):>8,} rows")
    print(f"  Labels      : {len(labels_df):>8,} rows")

    # 3. Build features
    print(f"\n{B}{C}[3/5] Building feature matrix ...{RS}")
    train_events = events_df[events_df["event_id"].isin(labels_df["event_id"])]
    df, feat_cols = build_X(train_events, attempts_df, endpoints_df, art)
    df = df.merge(labels_df, on="event_id", how="inner")
    X  = df[feat_cols]
    print(f"  Shape : {X.shape[0]:,} samples x {X.shape[1]} features")
    print(f"  Cols  : {', '.join(feat_cols)}")

    # 4. Evaluate classifiers
    print(f"\n{B}{C}[4/5] Evaluating classifiers (5-fold CV) ...{RS}")
    results = [
        evaluate(art["clf_replay"], X, df["safe_to_replay"].astype(int),
                 "clf_replay   --  Replay Confidence (binary)"),
        evaluate(art["clf_reason"], X, df["failure_reason"],
                 "clf_reason   --  Failure Reason    (multi-class)"),
        evaluate(art["clf_action"], X, df["recommended_action"],
                 "clf_action   --  Action Recommender (multi-class)"),
    ]

    # 5. Endpoint health
    print(f"\n{B}{C}[5/5] Endpoint health stats ...{RS}")
    endpoint_health_report(attempts_df)

    # Summary
    print_summary(results)
    print(f"{DIV}")
    print(f"  {G}{B}Report complete.{RS}")
    print(DIV + "\n")


if __name__ == "__main__":
    main()
