from flask import Flask, jsonify, request
from flask_cors import CORS
import yfinance as yf
import pandas as pd
import numpy as np
from scipy import stats
import warnings
warnings.filterwarnings('ignore')

app = Flask(__name__)
CORS(app)

# ─────────────────────────────────────────────
#  HELPER : calcul des rendements journaliers
# ─────────────────────────────────────────────
def get_returns(ticker: str, period: str = "1y") -> pd.Series:
    df = yf.download(ticker, period=period, progress=False, auto_adjust=True)
    if df.empty:
        raise ValueError(f"Ticker '{ticker}' introuvable ou données vides.")
    closes = df["Close"].squeeze()
    returns = closes.pct_change().dropna()
    return returns


def clean_series(s: pd.Series) -> pd.Series:
    """Nettoyage : supprime NaN, inf, et outliers extrêmes (±5 std)."""
    s = s.replace([np.inf, -np.inf], np.nan).dropna()
    mean, std = s.mean(), s.std()
    s = s[(s >= mean - 5 * std) & (s <= mean + 5 * std)]
    return s


# ─────────────────────────────────────────────
#  ROUTE 1 : données historiques (prix + volume)
# ─────────────────────────────────────────────
@app.route("/api/historical", methods=["GET"])
def historical():
    """
    Paramètres GET :
      ticker  : ex. AAPL
      period  : 1mo | 3mo | 6mo | 1y | 2y | 5y  (défaut 1y)
    """
    ticker = request.args.get("ticker", "AAPL").upper()
    period = request.args.get("period", "1y")

    try:
        df = yf.download(ticker, period=period, progress=False, auto_adjust=True)
        if df.empty:
            return jsonify({"error": f"Aucune donnée pour {ticker}"}), 404

        df = df.reset_index()
        df["Date"] = df["Date"].astype(str)

        # aplatir colonnes multi-index si nécessaire
        df.columns = [c[0] if isinstance(c, tuple) else c for c in df.columns]

        records = df[["Date", "Open", "High", "Low", "Close", "Volume"]].round(4).to_dict("records")

        return jsonify({
            "ticker": ticker,
            "period": period,
            "count": len(records),
            "data": records
        })

    except Exception as e:
        return jsonify({"error": str(e)}), 500


# ─────────────────────────────────────────────
#  ROUTE 2 : statistiques descriptives
# ─────────────────────────────────────────────
@app.route("/api/stats", methods=["POST"])
def descriptive_stats():
    """
    Body JSON :
      { "ticker": "AAPL", "period": "1y" }
    """
    body = request.get_json() or {}
    ticker = body.get("ticker", "AAPL").upper()
    period = body.get("period", "1y")

    try:
        returns = clean_series(get_returns(ticker, period))

        result = {
            "ticker": ticker,
            "period": period,
            "n": int(len(returns)),
            "mean": round(float(returns.mean()), 6),
            "median": round(float(returns.median()), 6),
            "std": round(float(returns.std()), 6),
            "variance": round(float(returns.var()), 8),
            "min": round(float(returns.min()), 6),
            "max": round(float(returns.max()), 6),
            "skewness": round(float(returns.skew()), 4),
            "kurtosis": round(float(returns.kurtosis()), 4),
            "q25": round(float(returns.quantile(0.25)), 6),
            "q75": round(float(returns.quantile(0.75)), 6),
            "iqr": round(float(returns.quantile(0.75) - returns.quantile(0.25)), 6),
            "annualized_return": round(float(returns.mean() * 252), 6),
            "annualized_volatility": round(float(returns.std() * np.sqrt(252)), 6),
            "sharpe_approx": round(float((returns.mean() * 252) / (returns.std() * np.sqrt(252))), 4),
        }

        return jsonify(result)

    except Exception as e:
        return jsonify({"error": str(e)}), 500


# ─────────────────────────────────────────────
#  ROUTE 3 : Test de Mann-Whitney U  ← CŒUR DU PROJET
# ─────────────────────────────────────────────
@app.route("/api/mann-whitney", methods=["POST"])
def mann_whitney():
    """
    Body JSON :
      { "ticker1": "AAPL", "ticker2": "MSFT", "period": "1y", "alpha": 0.05 }
    OU avec données directes :
      { "group1": [...], "group2": [...], "alpha": 0.05 }
    """
    body = request.get_json() or {}
    alpha = float(body.get("alpha", 0.05))

    try:
        # --- récupération des données ---
        if "ticker1" in body and "ticker2" in body:
            period = body.get("period", "1y")
            t1 = body["ticker1"].upper()
            t2 = body["ticker2"].upper()
            g1 = clean_series(get_returns(t1, period))
            g2 = clean_series(get_returns(t2, period))
            label1, label2 = t1, t2
        else:
            g1 = clean_series(pd.Series(body["group1"]))
            g2 = clean_series(pd.Series(body["group2"]))
            label1 = body.get("label1", "Groupe 1")
            label2 = body.get("label2", "Groupe 2")

        # --- test Mann-Whitney U ---
        u_stat, p_value = stats.mannwhitneyu(g1, g2, alternative="two-sided")

        # --- taille d'effet (r = Z / sqrt(N)) ---
        n1, n2 = len(g1), len(g2)
        n_total = n1 + n2
        z_score = (u_stat - (n1 * n2 / 2)) / np.sqrt(n1 * n2 * (n1 + n2 + 1) / 12)
        effect_size_r = abs(z_score) / np.sqrt(n_total)

        reject_h0 = bool(p_value < alpha)

        if effect_size_r < 0.1:
            effect_label = "négligeable"
        elif effect_size_r < 0.3:
            effect_label = "petit"
        elif effect_size_r < 0.5:
            effect_label = "modéré"
        else:
            effect_label = "grand"

        return jsonify({
            "test": "Mann-Whitney U",
            "label1": label1,
            "label2": label2,
            "n1": n1,
            "n2": n2,
            "u_statistic": round(float(u_stat), 4),
            "z_score": round(float(z_score), 4),
            "p_value": round(float(p_value), 6),
            "alpha": alpha,
            "reject_h0": reject_h0,
            "conclusion": (
                f"Différence significative entre {label1} et {label2} (H₀ rejetée)"
                if reject_h0 else
                f"Aucune différence significative entre {label1} et {label2} (H₀ non rejetée)"
            ),
            "effect_size_r": round(float(effect_size_r), 4),
            "effect_label": effect_label,
            "group1_stats": {
                "median": round(float(g1.median()), 6),
                "mean": round(float(g1.mean()), 6),
                "std": round(float(g1.std()), 6),
            },
            "group2_stats": {
                "median": round(float(g2.median()), 6),
                "mean": round(float(g2.mean()), 6),
                "std": round(float(g2.std()), 6),
            },
            "returns1": g1.round(6).tolist(),
            "returns2": g2.round(6).tolist(),
        })

    except Exception as e:
        return jsonify({"error": str(e)}), 500


# ─────────────────────────────────────────────
#  ROUTE 4 : comparaison multi-actions
# ─────────────────────────────────────────────
@app.route("/api/compare", methods=["POST"])
def compare():
    """
    Body JSON :
      { "tickers": ["AAPL", "MSFT", "GOOGL"], "period": "1y" }
    """
    body = request.get_json() or {}
    tickers = [t.upper() for t in body.get("tickers", ["AAPL", "MSFT"])]
    period = body.get("period", "1y")

    try:
        results = {}
        for t in tickers:
            r = clean_series(get_returns(t, period))
            results[t] = {
                "mean_return": round(float(r.mean()), 6),
                "annualized_return": round(float(r.mean() * 252), 4),
                "annualized_volatility": round(float(r.std() * np.sqrt(252)), 4),
                "sharpe": round(float((r.mean() * 252) / (r.std() * np.sqrt(252))), 4),
                "median": round(float(r.median()), 6),
                "skewness": round(float(r.skew()), 4),
                "max_drawdown": round(float(r.min()), 6),
                "n": int(len(r)),
            }

        # corrélations entre paires
        correlations = {}
        for i, t1 in enumerate(tickers):
            for t2 in tickers[i+1:]:
                r1 = clean_series(get_returns(t1, period))
                r2 = clean_series(get_returns(t2, period))
                common = r1.index.intersection(r2.index)
                if len(common) > 10:
                    corr = r1.loc[common].corr(r2.loc[common])
                    correlations[f"{t1}_vs_{t2}"] = round(float(corr), 4)

        return jsonify({
            "tickers": tickers,
            "period": period,
            "stats": results,
            "correlations": correlations,
        })

    except Exception as e:
        return jsonify({"error": str(e)}), 500


# ─────────────────────────────────────────────
#  ROUTE 5 : transactions (volumes + prix OHLC)
# ─────────────────────────────────────────────
@app.route("/api/transactions", methods=["GET"])
def transactions():
    """
    Paramètres GET :
      ticker : ex. AAPL
      period : 1mo | 3mo | 6mo | 1y
      limit  : nombre de lignes à retourner (défaut 50)
    """
    ticker = request.args.get("ticker", "AAPL").upper()
    period = request.args.get("period", "3mo")
    limit  = int(request.args.get("limit", 50))

    try:
        df = yf.download(ticker, period=period, progress=False, auto_adjust=True)
        if df.empty:
            return jsonify({"error": f"Aucune donnée pour {ticker}"}), 404

        df = df.reset_index()
        df["Date"] = df["Date"].astype(str)
        df.columns = [c[0] if isinstance(c, tuple) else c for c in df.columns]

        df["Daily_Return"] = df["Close"].pct_change().round(6)
        df["Direction"] = df["Daily_Return"].apply(
            lambda x: "up" if x > 0 else ("down" if x < 0 else "neutral")
        )

        records = df.tail(limit)[
            ["Date", "Open", "High", "Low", "Close", "Volume", "Daily_Return", "Direction"]
        ].round(4).to_dict("records")

        return jsonify({
            "ticker": ticker,
            "period": period,
            "count": len(records),
            "transactions": records
        })

    except Exception as e:
        return jsonify({"error": str(e)}), 500


# ─────────────────────────────────────────────
#  ROUTE 6 : health check
# ─────────────────────────────────────────────
@app.route("/api/health", methods=["GET"])
def health():
    return jsonify({"status": "ok", "message": "API Mann-Whitney BDA2 opérationnelle"})


if __name__ == "__main__":
    app.run(debug=True, port=5000)
