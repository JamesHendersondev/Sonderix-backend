import * as dotenv from 'dotenv';
import * as fs from 'fs';
import * as path from 'path';

export type Environment = 'development' | 'test' | 'production';
export type PriorityMode = 'script' | 'envFile';

interface EnvLoaderOptions {
  env?: Environment;
  envPath?: string;
  override?: boolean;
  priority?: PriorityMode;
}

let envLoaded = false;

const detectEnvironment = (): Environment => {
  const nodeEnv = process.env.NODE_ENV?.toLowerCase();

  switch (nodeEnv) {
    case 'development':
    case 'dev':
      return 'development';
    case 'test':
    case 'testing':
      return 'test';
    case 'production':
    case 'prod':
      return 'production';
    default:
      return 'development';
  }
};

const getCurrentEnvironment = (): Environment => {
  if (!envLoaded) {
    console.warn(
      'Warning: getCurrentEnvironment() called before loadEnvFile(). Please call loadEnvFile() first to ensure environment is properly configured.'
    );
  }
  return detectEnvironment();
};

const envFileExists = (
  env: Environment,
  envPath: string = process.cwd()
): boolean => {
  const envFileMap: Record<Environment, string> = {
    development: '.env',
    test: '.env.test',
    production: '.env.production',
  };

  const envFilePath = path.resolve(envPath, envFileMap[env]);
  return fs.existsSync(envFilePath);
};

const loadEnvFile = (
  options: EnvLoaderOptions = {}
): dotenv.DotenvConfigOutput => {
  const {
    env = detectEnvironment(),
    envPath = process.cwd(),
    override = true,
    priority = 'script',
  } = options;

  const envFileMap: Record<Environment, string> = {
    development: '.env',
    test: '.env.test',
    production: '.env.production',
  };

  const envFileName = envFileMap[env];
  const envFilePath = path.resolve(envPath, envFileName);

  if (!fs.existsSync(envFilePath)) {
    if (env === 'development' || env === 'production') {
      throw new Error(
        `Environment file not found: ${envFilePath}\n` +
          `Please create a ${envFileName} file in your project root.`
      );
    }

    if (env === 'test') {
      console.warn(
        `⚠️  Warning: Environment file not found: ${envFilePath}\n` +
          `   Continuing without ${envFileName}. Using existing environment variables.`
      );

      if (!process.env.NODE_ENV) {
        process.env.NODE_ENV = env;
      }

      envLoaded = true;
      return { parsed: {} };
    }
  }

  const result = dotenv.config({
    path: envFilePath,
    override,
    quiet: true,
  });

  if (result.error) {
    throw new Error(`Failed to load environment file: ${result.error.message}`);
  }

  if (options.env) {
    const envFileNodeEnv = result.parsed?.NODE_ENV?.toLowerCase();
    const scriptEnv = options.env;

    const normalizedEnvFileEnv =
      envFileNodeEnv === 'dev'
        ? 'development'
        : envFileNodeEnv === 'testing'
          ? 'test'
          : envFileNodeEnv === 'prod'
            ? 'production'
            : envFileNodeEnv;

    if (normalizedEnvFileEnv && normalizedEnvFileEnv !== scriptEnv) {
      if (priority === 'script') {
        console.warn(
          `\n⚠️  NODE_ENV Conflict Detected:\n` +
            `   Script specified: '${scriptEnv}'\n` +
            `   ${envFileName} contains: '${envFileNodeEnv}'\n` +
            `   Using script value: '${scriptEnv}' (priority: 'script')\n` +
            `   To use the env file value instead, set: loadEnvFile({ env: '${scriptEnv}', priority: 'envFile' })\n`
        );
        process.env.NODE_ENV = scriptEnv;
      } else {
        console.warn(
          `\n⚠️  NODE_ENV Conflict Detected:\n` +
            `   Script specified: '${scriptEnv}'\n` +
            `   ${envFileName} contains: '${envFileNodeEnv}'\n` +
            `   Using env file value: '${envFileNodeEnv}' (priority: 'envFile')\n`
        );
      }
    } else {
      process.env.NODE_ENV = scriptEnv;
    }
  } else if (!process.env.NODE_ENV) {
    process.env.NODE_ENV = env;
  }

  envLoaded = true;

  return result;
};

export { envFileExists, getCurrentEnvironment, loadEnvFile };
