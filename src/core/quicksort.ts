import type {
  AlgorithmRunResult,
  PartitionScheme,
  PivotStrategy,
  SortableItem,
  SortOrder,
  VisualizerStackFrame,
  VisualizerStep,
} from '../types/sortlab';
import { createSeededRng } from '../utils/prng';

export interface SortExecutionOptions {
  order: SortOrder;
  partitionScheme: PartitionScheme;
  pivotStrategy: PivotStrategy;
  smallerFirstOptimization: boolean;
  seed: number;
  timeoutMs: number;
}

export function compareSortableItems(
  a: SortableItem,
  b: SortableItem,
  order: SortOrder
): number {
  const dir = order === 'asc' ? 1 : -1;
  if (a.primary !== b.primary) {
    return a.primary < b.primary ? -dir : dir;
  }
  if (a.secondary !== b.secondary) {
    // Secondary tie-breaker sign is encoded into secondary/tertiary or compared ascending for IDs
    return a.secondary < b.secondary ? -1 : 1;
  }
  if (a.tertiary !== b.tertiary) {
    return a.tertiary < b.tertiary ? -1 : 1;
  }
  return 0;
}

export function choosePivotIndex(
  arr: SortableItem[],
  low: number,
  high: number,
  strategy: PivotStrategy,
  order: SortOrder,
  rng: () => number,
  counters: { comparisons: number }
): number {
  if (low >= high) return low;
  switch (strategy) {
    case 'first':
      return low;
    case 'last':
      return high;
    case 'middle':
      return low + ((high - low) >> 1);
    case 'random':
      return low + Math.floor(rng() * (high - low + 1));
    case 'median_of_three': {
      const mid = low + ((high - low) >> 1);
      const a = arr[low];
      const b = arr[mid];
      const c = arr[high];
      counters.comparisons += 2;
      const ab = compareSortableItems(a, b, order);
      const bc = compareSortableItems(b, c, order);
      if ((ab <= 0 && bc <= 0) || (ab >= 0 && bc >= 0)) {
        return mid;
      }
      counters.comparisons += 1;
      const ac = compareSortableItems(a, c, order);
      if ((ab <= 0 && ac >= 0) || (ab >= 0 && ac <= 0)) {
        return low;
      }
      return high;
    }
  }
}

function swapItems(
  arr: SortableItem[],
  i: number,
  j: number,
  counters: { swaps: number }
): void {
  if (i === j) return;
  const tmp = arr[i];
  arr[i] = arr[j];
  arr[j] = tmp;
  counters.swaps += 1;
}

function partitionLomuto(
  arr: SortableItem[],
  low: number,
  high: number,
  order: SortOrder,
  pivotStrategy: PivotStrategy,
  rng: () => number,
  counters: { comparisons: number; swaps: number }
): number {
  const pivotIdx = choosePivotIndex(
    arr,
    low,
    high,
    pivotStrategy,
    order,
    rng,
    counters
  );
  swapItems(arr, pivotIdx, high, counters);
  const pivot = arr[high];
  let i = low - 1;
  for (let j = low; j < high; j++) {
    counters.comparisons += 1;
    if (compareSortableItems(arr[j], pivot, order) <= 0) {
      i += 1;
      swapItems(arr, i, j, counters);
    }
  }
  swapItems(arr, i + 1, high, counters);
  return i + 1;
}

function partitionHoare(
  arr: SortableItem[],
  low: number,
  high: number,
  order: SortOrder,
  pivotStrategy: PivotStrategy,
  rng: () => number,
  counters: { comparisons: number; swaps: number }
): number {
  const pivotIdx = choosePivotIndex(
    arr,
    low,
    high,
    pivotStrategy,
    order,
    rng,
    counters
  );
  // Place chosen pivot at `low` so Hoare guarantees low <= j < high without infinite loop.
  swapItems(arr, pivotIdx, low, counters);
  const pivot = arr[low];
  let i = low - 1;
  let j = high + 1;

  while (true) {
    do {
      i += 1;
      counters.comparisons += 1;
    } while (compareSortableItems(arr[i], pivot, order) < 0);

    do {
      j -= 1;
      counters.comparisons += 1;
    } while (compareSortableItems(arr[j], pivot, order) > 0);

    if (i >= j) {
      return j;
    }
    swapItems(arr, i, j, counters);
  }
}

export function verifySortedResult(
  original: SortableItem[],
  sorted: SortableItem[],
  order: SortOrder
): boolean {
  if (original.length !== sorted.length) return false;

  for (let i = 1; i < sorted.length; i++) {
    if (compareSortableItems(sorted[i - 1], sorted[i], order) > 0) {
      return false;
    }
  }

  // Multiset verification via ID frequency map
  const counts = new Map<number, number>();
  for (let i = 0; i < original.length; i++) {
    const id = original[i].id;
    counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  for (let i = 0; i < sorted.length; i++) {
    const id = sorted[i].id;
    const prev = counts.get(id);
    if (prev === undefined || prev <= 0) {
      return false;
    }
    counts.set(id, prev - 1);
  }
  return true;
}

class BenchmarkTimeoutError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'BenchmarkTimeoutError';
  }
}

export function runQuickSortRecursive(
  input: SortableItem[],
  options: SortExecutionOptions
): { result: AlgorithmRunResult; sorted: SortableItem[] } {
  const arr = input.slice();
  const counters = { comparisons: 0, swaps: 0 };
  const rng = createSeededRng(options.seed);
  const start = performance.now();
  const deadline = start + options.timeoutMs;
  let maxDepth = 0;
  let opsSinceClockCheck = 0;

  const checkTimeout = () => {
    opsSinceClockCheck += 1;
    if ((opsSinceClockCheck & 2047) === 0 && performance.now() > deadline) {
      throw new BenchmarkTimeoutError(
        `Eksekusi melebihi batas waktu ${options.timeoutMs} ms`
      );
    }
  };

  const sortLomuto = (low: number, high: number, depth: number): void => {
    if (depth > maxDepth) maxDepth = depth;
    if (low >= high) return;
    checkTimeout();
    const pi = partitionLomuto(
      arr,
      low,
      high,
      options.order,
      options.pivotStrategy,
      rng,
      counters
    );
    sortLomuto(low, pi - 1, depth + 1);
    sortLomuto(pi + 1, high, depth + 1);
  };

  const sortHoare = (low: number, high: number, depth: number): void => {
    if (depth > maxDepth) maxDepth = depth;
    if (low >= high) return;
    checkTimeout();
    const pi = partitionHoare(
      arr,
      low,
      high,
      options.order,
      options.pivotStrategy,
      rng,
      counters
    );
    sortHoare(low, pi, depth + 1);
    sortHoare(pi + 1, high, depth + 1);
  };

  try {
    if (arr.length > 1) {
      if (options.partitionScheme === 'lomuto') {
        sortLomuto(0, arr.length - 1, 1);
      } else {
        sortHoare(0, arr.length - 1, 1);
      }
    } else if (arr.length === 1) {
      maxDepth = 1;
    }

    const elapsed = performance.now() - start;
    const isSortedVerified = verifySortedResult(input, arr, options.order);
    return {
      sorted: arr,
      result: {
        status: isSortedVerified ? 'success' : 'error',
        medianTimeMs: elapsed,
        trialTimesMs: [elapsed],
        comparisons: counters.comparisons,
        swaps: counters.swaps,
        maxStackDepth: maxDepth,
        isSortedVerified,
        errorMessage: isSortedVerified
          ? null
          : 'Hasil pengurutan gagal melewati validator monoton/multiset',
      },
    };
  } catch (err) {
    if (err instanceof RangeError) {
      return {
        sorted: arr,
        result: {
          status: 'stack_overflow',
          medianTimeMs: null,
          trialTimesMs: [],
          comparisons: counters.comparisons,
          swaps: counters.swaps,
          maxStackDepth: maxDepth,
          isSortedVerified: false,
          errorMessage: err.message || 'Maximum call stack size exceeded',
        },
      };
    }
    if (err instanceof BenchmarkTimeoutError) {
      return {
        sorted: arr,
        result: {
          status: 'timeout',
          medianTimeMs: null,
          trialTimesMs: [],
          comparisons: counters.comparisons,
          swaps: counters.swaps,
          maxStackDepth: maxDepth,
          isSortedVerified: false,
          errorMessage: err.message,
        },
      };
    }
    return {
      sorted: arr,
      result: {
        status: 'error',
        medianTimeMs: null,
        trialTimesMs: [],
        comparisons: counters.comparisons,
        swaps: counters.swaps,
        maxStackDepth: maxDepth,
        isSortedVerified: false,
        errorMessage: err instanceof Error ? err.message : String(err),
      },
    };
  }
}

export function runQuickSortIterative(
  input: SortableItem[],
  options: SortExecutionOptions
): { result: AlgorithmRunResult; sorted: SortableItem[] } {
  const arr = input.slice();
  const counters = { comparisons: 0, swaps: 0 };
  const rng = createSeededRng(options.seed);
  const start = performance.now();
  const deadline = start + options.timeoutMs;
  let maxDepth = 0;
  let iterations = 0;

  try {
    if (arr.length <= 1) {
      const elapsed = performance.now() - start;
      const isSortedVerified = verifySortedResult(input, arr, options.order);
      return {
        sorted: arr,
        result: {
          status: isSortedVerified ? 'success' : 'error',
          medianTimeMs: elapsed,
          trialTimesMs: [elapsed],
          comparisons: 0,
          swaps: 0,
          maxStackDepth: arr.length === 1 ? 1 : 0,
          isSortedVerified,
          errorMessage: null,
          smallerFirstOptimization: options.smallerFirstOptimization,
        },
      };
    }

    const stackLow: number[] = [0];
    const stackHigh: number[] = [arr.length - 1];
    maxDepth = 1;

    while (stackLow.length > 0) {
      iterations += 1;
      if ((iterations & 2047) === 0 && performance.now() > deadline) {
        throw new BenchmarkTimeoutError(
          `Eksekusi melebihi batas waktu ${options.timeoutMs} ms`
        );
      }

      const low = stackLow.pop()!;
      const high = stackHigh.pop()!;
      if (low >= high) continue;

      if (options.partitionScheme === 'lomuto') {
        const pi = partitionLomuto(
          arr,
          low,
          high,
          options.order,
          options.pivotStrategy,
          rng,
          counters
        );
        const leftLow = low;
        const leftHigh = pi - 1;
        const rightLow = pi + 1;
        const rightHigh = high;
        const leftSize = leftHigh - leftLow + 1;
        const rightSize = rightHigh - rightLow + 1;

        if (options.smallerFirstOptimization) {
          // Push larger partition first so smaller partition is popped and processed first.
          if (leftSize > rightSize) {
            if (leftLow < leftHigh) {
              stackLow.push(leftLow);
              stackHigh.push(leftHigh);
            }
            if (rightLow < rightHigh) {
              stackLow.push(rightLow);
              stackHigh.push(rightHigh);
            }
          } else {
            if (rightLow < rightHigh) {
              stackLow.push(rightLow);
              stackHigh.push(rightHigh);
            }
            if (leftLow < leftHigh) {
              stackLow.push(leftLow);
              stackHigh.push(leftHigh);
            }
          }
        } else {
          // Standard push order: push left then right (processes right first, mirrors recursion asymmetry)
          if (leftLow < leftHigh) {
            stackLow.push(leftLow);
            stackHigh.push(leftHigh);
          }
          if (rightLow < rightHigh) {
            stackLow.push(rightLow);
            stackHigh.push(rightHigh);
          }
        }
      } else {
        const pi = partitionHoare(
          arr,
          low,
          high,
          options.order,
          options.pivotStrategy,
          rng,
          counters
        );
        const leftLow = low;
        const leftHigh = pi;
        const rightLow = pi + 1;
        const rightHigh = high;
        const leftSize = leftHigh - leftLow + 1;
        const rightSize = rightHigh - rightLow + 1;

        if (options.smallerFirstOptimization) {
          if (leftSize > rightSize) {
            if (leftLow < leftHigh) {
              stackLow.push(leftLow);
              stackHigh.push(leftHigh);
            }
            if (rightLow < rightHigh) {
              stackLow.push(rightLow);
              stackHigh.push(rightHigh);
            }
          } else {
            if (rightLow < rightHigh) {
              stackLow.push(rightLow);
              stackHigh.push(rightHigh);
            }
            if (leftLow < leftHigh) {
              stackLow.push(leftLow);
              stackHigh.push(leftHigh);
            }
          }
        } else {
          if (leftLow < leftHigh) {
            stackLow.push(leftLow);
            stackHigh.push(leftHigh);
          }
          if (rightLow < rightHigh) {
            stackLow.push(rightLow);
            stackHigh.push(rightHigh);
          }
        }
      }

      if (stackLow.length > maxDepth) {
        maxDepth = stackLow.length;
      }
    }

    const elapsed = performance.now() - start;
    const isSortedVerified = verifySortedResult(input, arr, options.order);
    return {
      sorted: arr,
      result: {
        status: isSortedVerified ? 'success' : 'error',
        medianTimeMs: elapsed,
        trialTimesMs: [elapsed],
        comparisons: counters.comparisons,
        swaps: counters.swaps,
        maxStackDepth: maxDepth,
        isSortedVerified,
        errorMessage: isSortedVerified
          ? null
          : 'Hasil pengurutan gagal melewati validator monoton/multiset',
        smallerFirstOptimization: options.smallerFirstOptimization,
      },
    };
  } catch (err) {
    if (err instanceof BenchmarkTimeoutError) {
      return {
        sorted: arr,
        result: {
          status: 'timeout',
          medianTimeMs: null,
          trialTimesMs: [],
          comparisons: counters.comparisons,
          swaps: counters.swaps,
          maxStackDepth: maxDepth,
          isSortedVerified: false,
          errorMessage: err.message,
          smallerFirstOptimization: options.smallerFirstOptimization,
        },
      };
    }
    return {
      sorted: arr,
      result: {
        status: 'error',
        medianTimeMs: null,
        trialTimesMs: [],
        comparisons: counters.comparisons,
        swaps: counters.swaps,
        maxStackDepth: maxDepth,
        isSortedVerified: false,
        errorMessage: err instanceof Error ? err.message : String(err),
        smallerFirstOptimization: options.smallerFirstOptimization,
      },
    };
  }
}

export function generateVisualizerTrace(
  input: SortableItem[],
  options: {
    order: SortOrder;
    pivotStrategy: PivotStrategy;
    partitionScheme: PartitionScheme;
    smallerFirstOptimization: boolean;
    seed: number;
  }
): VisualizerStep[] {
  const arr = input.slice();
  const steps: VisualizerStep[] = [];
  const rng = createSeededRng(options.seed);
  const sortedSet = new Set<number>();
  let comparisons = 0;
  let swaps = 0;

  // Track parallel simulated stacks: recursive call stack (active frames) & explicit iterative stack
  const recFrames: VisualizerStackFrame[] = [];
  const expFrames: VisualizerStackFrame[] = [{ low: 0, high: arr.length - 1, phase: 'pending' }];

  const snapshot = (
    desc: string,
    low: number,
    high: number,
    pivotIndex: number | null,
    pivotValue: number | null,
    iPointer: number | null,
    jPointer: number | null,
    swappedIndices: [number, number] | null,
    comparedIndices: [number, number] | null,
    callStackSnapshot: VisualizerStackFrame[],
    explicitStackSnapshot: VisualizerStackFrame[]
  ) => {
    steps.push({
      stepIndex: steps.length,
      array: arr.map((item) => item.primary),
      labels: arr.map((item) => item.label),
      low,
      high,
      pivotIndex,
      pivotValue,
      iPointer,
      jPointer,
      swappedIndices,
      comparedIndices,
      sortedIndices: Array.from(sortedSet),
      callStack: callStackSnapshot.map((f) => ({ ...f })),
      explicitStack: explicitStackSnapshot.map((f) => ({ ...f })),
      description: desc,
      comparisonsSoFar: comparisons,
      swapsSoFar: swaps,
    });
  };

  snapshot(
    `Keadaan awal: ${arr.length} elemen siap dipartisi`,
    0,
    Math.max(0, arr.length - 1),
    null,
    null,
    null,
    null,
    null,
    null,
    [{ low: 0, high: Math.max(0, arr.length - 1), phase: 'pending' }],
    expFrames
  );

  // Use recursive control flow to emit educational trace while showing how Explicit Stack mirrors/optimizes pending ranges
  const traceSort = (low: number, high: number): void => {
    if (low > high) return;
    if (low === high) {
      sortedSet.add(low);
      return;
    }

    // Pop matching range from expFrames if present, else sync display
    const poppedIdx = expFrames.findIndex((f) => f.low === low && f.high === high);
    if (poppedIdx >= 0) {
      expFrames.splice(poppedIdx, 1);
    }

    recFrames.push({ low, high, phase: 'partitioning' });

    const pivotChoice = choosePivotIndex(
      arr,
      low,
      high,
      options.pivotStrategy,
      options.order,
      rng,
      { comparisons }
    );

    if (options.partitionScheme === 'lomuto') {
      if (pivotChoice !== high) {
        const tmp = arr[pivotChoice];
        arr[pivotChoice] = arr[high];
        arr[high] = tmp;
        swaps += 1;
      }
      const pivotItem = arr[high];
      recFrames[recFrames.length - 1].pivotIndex = high;

      snapshot(
        `Pilih pivot indeks ${high} (nilai ${pivotItem.primary}) untuk rentang [${low}..${high}]`,
        low,
        high,
        high,
        pivotItem.primary,
        low - 1,
        low,
        pivotChoice !== high ? [pivotChoice, high] : null,
        null,
        recFrames,
        expFrames
      );

      let i = low - 1;
      for (let j = low; j < high; j++) {
        comparisons += 1;
        const cmp = compareSortableItems(arr[j], pivotItem, options.order);
        snapshot(
          `Bandingkan elemen [${j}] (${arr[j].primary}) dengan pivot (${pivotItem.primary})`,
          low,
          high,
          high,
          pivotItem.primary,
          i,
          j,
          null,
          [j, high],
          recFrames,
          expFrames
        );

        if (cmp <= 0) {
          i += 1;
          if (i !== j) {
            const t = arr[i];
            arr[i] = arr[j];
            arr[j] = t;
            swaps += 1;
            snapshot(
              `Tukar elemen [${i}] (${arr[i].primary}) dan [${j}] (${arr[j].primary})`,
              low,
              high,
              high,
              pivotItem.primary,
              i,
              j,
              [i, j],
              null,
              recFrames,
              expFrames
            );
          }
        }
      }

      const pi = i + 1;
      if (pi !== high) {
        const t = arr[pi];
        arr[pi] = arr[high];
        arr[high] = t;
        swaps += 1;
      }
      sortedSet.add(pi);

      // Push pending subproblems to explicit stack preview
      const leftLow = low;
      const leftHigh = pi - 1;
      const rightLow = pi + 1;
      const rightHigh = high;
      const nextFrames: VisualizerStackFrame[] = [];
      if (options.smallerFirstOptimization) {
        const leftLen = leftHigh - leftLow + 1;
        const rightLen = rightHigh - rightLow + 1;
        if (leftLen > rightLen) {
          if (leftLow < leftHigh) nextFrames.push({ low: leftLow, high: leftHigh, phase: 'pending' });
          if (rightLow < rightHigh) nextFrames.push({ low: rightLow, high: rightHigh, phase: 'pending' });
        } else {
          if (rightLow < rightHigh) nextFrames.push({ low: rightLow, high: rightHigh, phase: 'pending' });
          if (leftLow < leftHigh) nextFrames.push({ low: leftLow, high: leftHigh, phase: 'pending' });
        }
      } else {
        if (leftLow < leftHigh) nextFrames.push({ low: leftLow, high: leftHigh, phase: 'pending' });
        if (rightLow < rightHigh) nextFrames.push({ low: rightLow, high: rightHigh, phase: 'pending' });
      }
      expFrames.push(...nextFrames);

      snapshot(
        `Pivot ditempatkan di indeks final ${pi}; partisi [${low}..${pi - 1}] dan [${pi + 1}..${high}]`,
        low,
        high,
        pi,
        pivotItem.primary,
        pi,
        high,
        pi !== high ? [pi, high] : null,
        null,
        recFrames,
        expFrames
      );

      recFrames[recFrames.length - 1].phase = 'left';
      traceSort(low, pi - 1);
      recFrames[recFrames.length - 1].phase = 'right';
      traceSort(pi + 1, high);
      recFrames.pop();
    } else {
      // Hoare trace
      if (pivotChoice !== low) {
        const t = arr[pivotChoice];
        arr[pivotChoice] = arr[low];
        arr[low] = t;
        swaps += 1;
      }
      const pivotItem = arr[low];
      recFrames[recFrames.length - 1].pivotIndex = low;

      snapshot(
        `Hoare: pilih pivot (${pivotItem.primary}) di indeks ${low} untuk [${low}..${high}]`,
        low,
        high,
        low,
        pivotItem.primary,
        low,
        high,
        pivotChoice !== low ? [pivotChoice, low] : null,
        null,
        recFrames,
        expFrames
      );

      let i = low - 1;
      let j = high + 1;
      let split = low;
      while (true) {
        do {
          i += 1;
          comparisons += 1;
        } while (compareSortableItems(arr[i], pivotItem, options.order) < 0);

        do {
          j -= 1;
          comparisons += 1;
        } while (compareSortableItems(arr[j], pivotItem, options.order) > 0);

        if (i >= j) {
          split = j;
          break;
        }

        const t = arr[i];
        arr[i] = arr[j];
        arr[j] = t;
        swaps += 1;
        snapshot(
          `Hoare tukar [${i}] (${arr[i].primary}) dan [${j}] (${arr[j].primary})`,
          low,
          high,
          low,
          pivotItem.primary,
          i,
          j,
          [i, j],
          [i, j],
          recFrames,
          expFrames
        );
      }

      const leftLow = low;
      const leftHigh = split;
      const rightLow = split + 1;
      const rightHigh = high;
      if (leftLow < leftHigh) expFrames.push({ low: leftLow, high: leftHigh, phase: 'pending' });
      if (rightLow < rightHigh) expFrames.push({ low: rightLow, high: rightHigh, phase: 'pending' });

      snapshot(
        `Hoare selesai di batas ${split}; subrentang [${low}..${split}] dan [${split + 1}..${high}]`,
        low,
        high,
        null,
        pivotItem.primary,
        i,
        split,
        null,
        null,
        recFrames,
        expFrames
      );

      recFrames[recFrames.length - 1].phase = 'left';
      traceSort(low, split);
      recFrames[recFrames.length - 1].phase = 'right';
      traceSort(split + 1, high);
      recFrames.pop();
    }
  };

  if (arr.length > 0) {
    traceSort(0, arr.length - 1);
  }
  for (let idx = 0; idx < arr.length; idx++) {
    sortedSet.add(idx);
  }
  snapshot(
    `Selesai: seluruh ${arr.length} elemen terurut dengan ${comparisons} perbandingan dan ${swaps} pertukaran.`,
    0,
    Math.max(0, arr.length - 1),
    null,
    null,
    null,
    null,
    null,
    null,
    [],
    []
  );

  return steps;
}
