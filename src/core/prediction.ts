export interface Stat { mu: number; sigma: number }

export type PredictSpec =
  | { op: 'seq' }
  | { op: 'fanout'; n: number }
  | { op: 'fanin' }
  | { op: 'delegate'; p: number[]; accuracy: number }

// Stats are the per-child measured Stats, in declaration order.
export function predict(spec: PredictSpec, children: Stat[]): Stat {
  switch (spec.op) {
    case 'seq':
      return {
        mu: children.reduce((m, c) => m * c.mu, 1),
        sigma: children.reduce((s, c) => Math.max(s, c.sigma), 0),
      }
    case 'fanout': {
      const c = children[0]!
      return { mu: c.mu, sigma: c.sigma / Math.sqrt(spec.n) }
    }
    case 'fanin': {
      // The reducer folds N parallel inputs. Today we model the composite as the reducer's own
      // measured mu: the reducer's competence already reflects typical inputs. A min-input penalty
      // (mu = reducer.mu * min(inputMus)) was considered but is deferred — Task 12 residual tracking
      // will show empirically whether fanin needs it. Do not guess the model ahead of the data.
      const reducer = children[children.length - 1]!
      return { mu: reducer.mu, sigma: reducer.sigma }
    }
    case 'delegate': {
      const weighted = spec.p.reduce((acc, p, i) => acc + p * (children[i]?.mu ?? 0), 0)
      return { mu: weighted * spec.accuracy, sigma: Math.max(...children.map((c) => c.sigma)) }
    }
  }
}
