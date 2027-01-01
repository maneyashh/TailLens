"""Adaptive Conformal Inference (ACI) & parameter-free AgACI calibration module.

Implements:
- AdaptiveConformalState: Gibbs & Candes (NeurIPS 2021) online miscoverage tracker.
- AgAciEnsemble: Zaffran et al. (ICML 2022) parameter-free multi-expert online
  aggregation over multiple step-sizes gamma via exponentially weighted pinball loss.
"""

from __future__ import annotations

from dataclasses import dataclass, field

import numpy as np


@dataclass
class AdaptiveConformalState:
    target_alpha: float
    gamma: float
    alpha_min: float
    alpha_max: float
    current_alpha: float

    @classmethod
    def create(cls, target_alpha: float, gamma: float) -> "AdaptiveConformalState":
        a = float(target_alpha)
        a_min = max(0.001, a * 0.1)
        a_max = min(0.25, a * 12.0) if a <= 0.02 else min(0.35, a * 5.0)
        return cls(
            target_alpha=a,
            gamma=float(gamma),
            alpha_min=a_min,
            alpha_max=a_max,
            current_alpha=a,
        )

    def update(self, realized_return: float, predicted_var: float) -> float:
        """Strictly causal online update performed AFTER observing realized return."""
        err = 1.0 if realized_return < -predicted_var else 0.0
        self.current_alpha = float(
            np.clip(
                self.current_alpha + self.gamma * (self.target_alpha - err),
                self.alpha_min,
                self.alpha_max,
            )
        )
        return self.current_alpha


@dataclass
class AgAciEnsemble:
    """Parameter-free Aggregated Adaptive Conformal Inference (Zaffran et al., ICML 2022).

    Runs k parallel ACI experts across a logarithmic grid of step-sizes gamma and blends
    them online using exponentially weighted pinball loss (strictly causal).
    """

    target_alpha: float
    gammas: tuple[float, ...]
    eta: float
    experts: list[AdaptiveConformalState] = field(default_factory=list)
    log_weights: np.ndarray = field(default_factory=lambda: np.array([]))

    @classmethod
    def create(
        cls,
        target_alpha: float,
        gammas: tuple[float, ...] | None = None,
        eta: float | None = None,
    ) -> "AgAciEnsemble":
        a = float(target_alpha)
        if gammas is None:
            if a <= 0.015:
                gammas = (0.002, 0.005, 0.009, 0.016, 0.028)
            elif a <= 0.03:
                gammas = (0.004, 0.010, 0.018, 0.030, 0.050)
            else:
                gammas = (0.008, 0.018, 0.032, 0.055, 0.090)
        experts = [AdaptiveConformalState.create(a, g) for g in gammas]
        log_w = np.zeros(len(experts), dtype=float)
        # Scale learning rate inversely with typical pinball magnitude (0.0005–0.003)
        eff_eta = float(eta if eta is not None else 450.0)
        return cls(target_alpha=a, gammas=gammas, eta=eff_eta, experts=experts, log_weights=log_w)

    @property
    def weights(self) -> np.ndarray:
        shifted = self.log_weights - np.max(self.log_weights)
        w = np.exp(shifted)
        return w / np.sum(w)

    @property
    def current_alpha(self) -> float:
        w = self.weights
        alphas = np.array([ex.current_alpha for ex in self.experts], dtype=float)
        return float(np.dot(w, alphas))

    def step_experts_and_update(
        self,
        realized_return: float,
        sigma_t: float,
        past_residuals: np.ndarray,
    ) -> float:
        """Strictly causal online update AFTER observing realized_return at day t."""
        losses = np.zeros(len(self.experts), dtype=float)
        for i, ex in enumerate(self.experts):
            v_f, _ = quantile_and_es(past_residuals, ex.current_alpha, self.target_alpha)
            pred_v = max(v_f * sigma_t, 1e-6)
            diff = realized_return - (-pred_v)
            losses[i] = (self.target_alpha - 1.0) * diff if diff < 0.0 else self.target_alpha * diff
            ex.update(realized_return, pred_v)

        # Mild exponential forgetting keeps adaptation nimble across multi-year regime shifts
        self.log_weights = 0.992 * self.log_weights - self.eta * (losses - np.min(losses))
        return self.current_alpha


def quantile_and_es(past_residuals: np.ndarray, alpha_eff: float, fallback_alpha: float) -> tuple[float, float]:
    """Compute positive VaR and ES tail factors from strictly past standardized residuals."""
    if len(past_residuals) < 60:
        if fallback_alpha <= 0.015:
            return 2.60, 3.35
        if fallback_alpha <= 0.03:
            return 2.15, 2.75
        return 1.80, 2.40

    a = float(np.clip(alpha_eff, 1e-4, 0.45))
    q = float(np.quantile(past_residuals, a))
    tail = past_residuals[past_residuals <= q]
    es_z = float(np.mean(tail)) if len(tail) > 0 else q
    var_f = max(-q, 1e-4)
    es_f = max(-es_z, var_f)
    return var_f, es_f
