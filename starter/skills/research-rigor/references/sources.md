# Sources

The works cited in `../SKILL.md`, `traps.md` and `prereg-template.md`. The pages were read on 2026-12-10 unless noted.
Each entry gives what the skill takes from it, in summary. Where a publisher page refused automated access (HTTP 403),
the claim was checked in another copy by the same authors, and the entry says so.

## Backtest overfitting and multiple testing

1. **Bailey, D. H., & López de Prado, M. (2021). The False Strategy Theorem: A Financial Application of Experimental
   Mathematics.** *American Mathematical Monthly* 128(9). doi:10.1080/00029890.2021.1965068. Accepted manuscript:
   https://escholarship.org/uc/item/95t7k79q (accessed 2026-12-10).
   The expected maximum Sharpe ratio among K skill-less trials ≈ √V[SR]·[(1−γ)Z⁻¹(1−1/K) + γZ⁻¹(1−1/(Ke))]; at K = 1000
   it is 3.26 when the true Sharpe is zero. That expected maximum is the hurdle a reported Sharpe must beat.
2. **Bailey, D. H., Borwein, J. M., López de Prado, M., Salehipour, A., & Zhu, Q. J. (2015). Online tools for
   demonstration of backtest overfitting.** https://escholarship.org/uc/item/2329p290 (accessed 2026-12-10).
   Defines backtest overfitting as trying too many strategy variations relative to the data. It names it a main reason
   strategies that look good on paper disappoint, and an instance of multiple testing. It summarises the Minimum Backtest
   Length, the Probabilistic Sharpe Ratio, and the Deflated Sharpe Ratio formula (its eqs. 2–3, used in
   `prereg-template.md`). It cites the PBO paper (Bailey, Borwein, López de Prado & Zhu, *J. Computational Finance*) and
   "Pseudo-mathematics and financial charlatanism" (*Notices of the AMS* 61(5), 2014). Neither was read directly: SSRN
   and ams.org returned 403.
3. **Bailey, D. H., & López de Prado, M. (2014). The Deflated Sharpe Ratio: Correcting for Selection Bias, Backtest
   Overfitting and Non-Normality.** *Journal of Portfolio Management* 40(5), 94–107. doi:10.3905/jpm.2014.40.5.094.
   https://papers.ssrn.com/sol3/papers.cfm?abstract_id=2460551 (403 on 2026-12-10; formula read in source 2 instead).
4. **Harvey, C. R., Liu, Y., & Zhu, H. (2016). … and the Cross-Section of Expected Returns.** *Review of Financial
   Studies* 29(1), 5–68. Abstract: https://ideas.repec.org/a/oup/rfinst/v29y2016i1p5-68..html (accessed 2026-12-10).
   Because hundreds of factors have been mined, a new factor needs t > 3.0, not 2.0. Most claimed findings in financial
   economics are likely false.
5. **Gelman, A., & Loken, E. (2013). The garden of forking paths.**
   https://sites.stat.columbia.edu/gelman/research/unpublished/p_hacking.pdf (accessed 2026-12-10).
   Multiple comparisons arise even from one analysis, when the analysis choices would have differed had the data differed.
   No conscious fishing is needed.
6. **arch documentation: multiple comparison procedures.**
   https://arch.readthedocs.io/en/latest/multiple-comparison/background.html (accessed 2026-12-10).
   Bootstrap procedures that control the family-wise error rate when comparing many models. Primary references: White
   (2000) Reality Check, *Econometrica* 68(5); Hansen (2005) SPA, *JBES* 23(4); Romano & Wolf (2005) StepM, *Econometrica*
   73(4); Hansen, Lunde & Nason (2011) Model Confidence Set, *Econometrica* 79(2).
7. **statsmodels 0.15.0, `multipletests`.**
   https://www.statsmodels.org/stable/generated/statsmodels.stats.multitest.multipletests.html (accessed 2026-12-10).
   Bonferroni, Holm and other family-wise corrections; Benjamini-Hochberg (`fdr_bh`) and related false-discovery-rate methods.

## Cross-validation, leakage and time series

8. **scikit-learn 1.10.0, `TimeSeriesSplit`.**
   https://scikit-learn.org/stable/modules/generated/sklearn.model_selection.TimeSeriesSplit.html (accessed 2026-12-10).
   Never trains on the future. Training sets grow fold by fold. `gap` excludes samples from the end of each training set
   just before its test set.
9. **scikit-learn 1.10.0, Common pitfalls and recommended practices** (data leakage; controlling randomness).
   https://scikit-learn.org/stable/common_pitfalls.html (accessed 2026-12-10).
   Leakage is information not available at prediction time, and it inflates estimates. Split first, never fit on test
   data, and use a `Pipeline`. In its example, feature selection on all data gave 0.76 accuracy on pure noise against 0.5
   when done after the split. Also covers `random_state` rules for reproducible cross-validation.
10. **Kaufman, S., Rosset, S., & Perlich, C. (2011). Leakage in data mining: formulation, detection, and avoidance.**
    KDD 2011, 556–563. doi:10.1145/2020408.2020496. Copy read:
    https://www.cs.umb.edu/~ding/history/470_670_fall_2011/papers/cs670_Tran_PreferredPaper_LeakingInDataMining.pdf
    (accessed 2026-12-10). Leakage is information about the target that should not legitimately be available. It is
    usually unintentional and enters through collection and preparation. The paper proposes a learn-predict separation and
    gives competition cases (KDD Cup 2008, INFORMS 2010).
11. **Kapoor, S., & Narayanan, A. (2023). Leakage and the reproducibility crisis in machine-learning-based science.**
    *Patterns* 4, 100804. doi:10.1016/j.patter.2023.100804. Preprint abstract: https://arxiv.org/abs/2207.07048 (accessed
    2026-12-10). Leakage errors in 17 fields (329 papers in the preprint; later summaries give 294); an eight-type taxonomy;
    model info sheets. In civil-war prediction, complex models no longer beat logistic regression once leakage was fixed.
12. **skfolio, `CombinatorialPurgedCV`.**
    https://skfolio.org/generated/skfolio.model_selection.CombinatorialPurgedCV.html (accessed 2026-12-10).
    Purging removes training observations next to test sets; an embargo removes observations at the start of a training
    set that follows a test set. Combinatorial splits give several test paths. Reference: López de Prado, M. (2018).
    *Advances in Financial Machine Learning*, Wiley, ch. 7 and 12 (the book itself was not read).
13. **Brown, S. J., Goetzmann, W. N., Ibbotson, R. G., & Ross, S. A. (1992). Survivorship bias in performance studies.**
    *Review of Financial Studies* 5(4), 553–580. Abstract: https://ideas.repec.org/a/oup/rfinst/v5y1992i4p553-80.html
    (accessed 2026-12-10). A sample of survivors alone can make performance look predictable when it is not. The IDEAS
    page lists "Brown, Stephen J, et al."; the co-authors are as usually cited, not confirmed there.

## Inference, uncertainty and experiments

14. **American Statistical Association (2016). Statement on Statistical Significance and P-Values** (Wasserstein & Lazar,
    *The American Statistician* 70(2), doi:10.1080/00031305.2016.1154108). ASA release with the six principles:
    https://www.amstat.org/asa/files/pdfs/p-valuestatement.pdf (accessed 2026-12-10; the journal page returned 403).
    A p-value is not the probability the hypothesis is true, and it does not measure the size of an effect. Decisions
    should not rest on a threshold alone, and proper inference needs full reporting and transparency.
15. **arch documentation: time-series bootstraps.**
    https://arch.readthedocs.io/en/latest/bootstrap/timeseries-bootstraps.html (accessed 2026-12-10).
    Covers the stationary bootstrap (Politis & Romano 1994), the circular block and moving block bootstraps (the moving
    block is not recommended), and `optimal_block_length`.
16. **Bouthillier, X., et al. (2021). Accounting for Variance in Machine Learning Benchmarks.** MLSys 2021.
    https://arxiv.org/abs/2103.03098 (accessed 2026-12-10). Data sampling, initialisation and hyperparameter choice all
    move benchmark results. Comparisons need several sources of variation randomised across runs.
17. **Johari, R., Pekelis, L., & Walsh, D. J. Always Valid Inference: Bringing Sequential Analysis to A/B Testing.**
    https://arxiv.org/abs/1512.04922 (v3, 2019; accessed 2026-12-10). Fixed-horizon p-values become unreliable when
    people watch a test continuously and stop when they like. "Always valid" p-values stay valid at any stopping time.
18. **Nosek, B. A., Ebersole, C. R., DeHaven, A. C., & Mellor, D. T. (2018). The preregistration revolution.** *PNAS*.
    https://pmc.ncbi.nlm.nih.gov/articles/PMC5856500/ (accessed 2026-12-10). Prediction (testing on new data) and
    postdiction (explaining known data) get confused. Preregistration commits the plan before the outcomes are seen.

## Risk and sizing

19. **Thorp, E. O. (2006). The Kelly Criterion in Blackjack, Sports Betting, and the Stock Market.** Ch. 9 of *Handbook of
    Asset and Liability Management*, vol. 1 (Zenios & Ziemba, eds.). Copy read:
    https://www.gwern.net/doc/statistics/decision/2006-thorp.pdf (accessed 2026-12-10). Overbetting is punished far more
    than underbetting. Betting full Kelly on an edge estimated at twice its true size gives zero growth; betting 1.5× that
    estimated Kelly gives ruin. Edges from data mining are likely overestimated, so bet a fraction of Kelly (§7.3).
