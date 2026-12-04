import { ParserRuntimeMode } from './ParserRuntimeMode';

/**
 * Optional settings for a parse. ParserOptions validates the supplied values
 * and fills in the defaults.
 */
export interface ParserConfiguration {
  /**
   * Caches completed rule matches and eligible expression matches within a
   * parse. Enabled by default.
   */
  readonly memoizationEnabled?: boolean;

  /**
   * Limits the number of entries in each memo table. The default `null`
   * leaves the tables unbounded. Use `0` to skip storing completed matches.
   */
  readonly maxCacheEntries?: number | null;

  /**
   * Keeps only the first expected expression at the furthest failure.
   * By default, the parser collects all expectations at that position.
   */
  readonly optimizeErrors?: boolean;

  /**
   * Reuses zero-width match results at the same offset.
   * Disabled by default.
   */
  readonly reuseEmptyMatches?: boolean;

  /**
   * Defers extracting a node's text from the source until it is requested.
   * Enabled by default.
   */
  readonly lazyNodeText?: boolean;

  /**
   * Selects the parser runtime. The default `auto` chooses bottom-up parsing
   * for grammars that require left recursion and packrat otherwise.
   */
  readonly runtimeMode?: ParserRuntimeMode;

  /**
   * Limits the number of simultaneously active rule calls.
   * The default `null` leaves this limit unset.
   */
  readonly maxRuleDepth?: number | null;
}

/**
 * Holds the validated settings used by the parser runtime.
 * The `with…` methods return new options with one setting updated.
 */
export class ParserOptions {
  private readonly config: Required<ParserConfiguration>;

  /**
   * Creates options from named settings and fills in omitted values.
   */
  constructor(configuration?: ParserConfiguration);

  /**
   * Creates options using positional arguments.
   * Use named settings to specify a maximum rule depth.
   */
  constructor(
    memoizationEnabled?: boolean,
    maxCacheEntries?: number | null,
    optimizeErrors?: boolean,
    reuseEmptyMatches?: boolean,
    lazyNodeText?: boolean,
    runtimeMode?: ParserRuntimeMode,
  );
  constructor(
    first: ParserConfiguration | boolean = {},
    maxCacheEntries: number | null = null,
    optimizeErrors = false,
    reuseEmptyMatches = false,
    lazyNodeText = true,
    runtimeMode: ParserRuntimeMode = ParserRuntimeMode.Auto,
  ) {
    const options =
      typeof first === 'boolean'
        ? {
            memoizationEnabled: first,
            maxCacheEntries,
            optimizeErrors,
            reuseEmptyMatches,
            lazyNodeText,
            runtimeMode,
          }
        : first;
    const maxEntries = options.maxCacheEntries ?? null;
    if (
      maxEntries !== null &&
      (!Number.isSafeInteger(maxEntries) || maxEntries < 0)
    ) {
      throw new RangeError(
        'maxCacheEntries must be a nonnegative safe integer.',
      );
    }

    const maxDepth = options.maxRuleDepth ?? null;
    if (
      maxDepth !== null &&
      (!Number.isSafeInteger(maxDepth) || maxDepth <= 0)
    ) {
      throw new RangeError('maxRuleDepth must be a positive safe integer.');
    }

    const mode = options.runtimeMode ?? ParserRuntimeMode.Auto;
    if (!Object.values(ParserRuntimeMode).includes(mode)) {
      throw new RangeError(`Invalid parser runtime mode: ${mode}`);
    }

    this.config = {
      memoizationEnabled: options.memoizationEnabled ?? true,
      maxCacheEntries: maxEntries,
      optimizeErrors: options.optimizeErrors ?? false,
      reuseEmptyMatches: options.reuseEmptyMatches ?? false,
      lazyNodeText: options.lazyNodeText ?? true,
      runtimeMode: mode,
      maxRuleDepth: maxDepth,
    };
  }

  /*
   * Defaults
   */
  static defaults(): ParserOptions {
    return new ParserOptions();
  }

  /*
   * Read options
   */
  memoizationEnabled(): boolean {
    return this.config.memoizationEnabled;
  }
  maxCacheEntries(): number | null {
    return this.config.maxCacheEntries;
  }
  optimizeErrors(): boolean {
    return this.config.optimizeErrors;
  }
  reuseEmptyMatches(): boolean {
    return this.config.reuseEmptyMatches;
  }
  lazyNodeText(): boolean {
    return this.config.lazyNodeText;
  }
  runtimeMode(): ParserRuntimeMode {
    return this.config.runtimeMode;
  }
  maxRuleDepth(): number | null {
    return this.config.maxRuleDepth;
  }

  /*
   * Copy with updated options
   */
  withMemoization(memoizationEnabled: boolean): ParserOptions {
    return new ParserOptions({ ...this.config, memoizationEnabled });
  }
  withMaxCacheEntries(maxCacheEntries: number | null): ParserOptions {
    return new ParserOptions({ ...this.config, maxCacheEntries });
  }
  withOptimizeErrors(optimizeErrors: boolean): ParserOptions {
    return new ParserOptions({ ...this.config, optimizeErrors });
  }
  withReuseEmptyMatches(reuseEmptyMatches: boolean): ParserOptions {
    return new ParserOptions({ ...this.config, reuseEmptyMatches });
  }
  withLazyNodeText(lazyNodeText: boolean): ParserOptions {
    return new ParserOptions({ ...this.config, lazyNodeText });
  }
  withRuntimeMode(runtimeMode: ParserRuntimeMode): ParserOptions {
    return new ParserOptions({ ...this.config, runtimeMode });
  }
  withMaxRuleDepth(maxRuleDepth: number | null): ParserOptions {
    return new ParserOptions({ ...this.config, maxRuleDepth });
  }
}
