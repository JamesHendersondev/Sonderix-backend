const applicationConfig = {
  /**
   * Toggle for console logging errors.
   * Default: true in dev, false in production
   * Can be overridden with LOG_ERRORS=true|false in .env
   */

  errorConsoleLog:
    process.env.LOG_ERRORS !== undefined
      ? process.env.LOG_ERRORS === 'true'
      : false,
};

export default applicationConfig;
