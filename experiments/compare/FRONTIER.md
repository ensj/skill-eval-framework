# h2h consolidated frontier — research-orchestration vs deep-research

| run | domain | tier | judge_ver | verify | orch q | deep q | Δq | orch cov | deep cov | orch falseRefut | deep falseRefut | winner |
|-----|--------|------|-----------|--------|--------|--------|----|---------|---------|----------------|----------------|--------|
| wf_553cf51 | EU-AI-Act | opus | reality | legacy | 0.8337 | 0.6725 | 0.161 | — | — | — | — | orchestration |
| wf_821201a | EU-AI-Act | sonnet | reality | legacy | 0.5437 | 0.6038 | -0.06 | 1 | 0.8333 | — | — | deep-research |
| wf_da72b91 | EU-AI-Act | sonnet | reality | legacy | 0.6375 | 0.6417 | -0.004 | 1 | 0.8333 | 0 | 0.1667 | tie |
| wf_04ad893 | EU-AI-Act | sonnet | cg | legacy | 0.9667 | 0.8792 | 0.088 | 1 | 0.8333 | 0 | 0.1667 | orchestration |
| wf_55fedf8 | batteries | sonnet | cg | cred-v1 | 0.9688 | 0.3875 | 0.581 | 0.6 | 0.4 | 0.2 | 0.8 | orchestration |
| wf_2ab16e9 | batteries | sonnet | cg | cred-v2 | 0.8167 | 0.6125 | 0.204 | 0.8 | 0.4 | 0 | 0.6 | orchestration |
| wf_19515c8 | hubble | sonnet | cg | cred-v2 | 0.9875 | 0.975 | 0.013 | 1 | 1 | 0 | 0 | tie |
| wf_03b36b1 | EU-AI-Act | opus | cg | cred-v2 | 1 | 0.9625 | 0.037 | 1 | 1 | 0 | 0 | orchestration |
| wf_fa0972f | other | sonnet | cg | cred-v2 | 0.9437 | 1 | -0.056 | 0.8 | 1 | 0 | 0 | deep-research |
| wf_d96fb43 | other | sonnet | cg | cred-v2-faithful-v1 | 0.9812 | 1 | -0.019 | 0.8 | 1 | 0 | 0 | tie |

**Tally:** orchestration 5, deep-research 2, tie 3 (Δq threshold 0.03)

## corpus-grounded-judge runs only (directly comparable)
orchestration mean q=0.952  deep-research mean q=0.831  (n=7 runs)
orchestration mean det-coverage=0.857  deep-research=0.805
