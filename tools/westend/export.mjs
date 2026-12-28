import { runnerImport } from 'vite'
const { module: survey } = await runnerImport('./tools/westend/survey.mjs', {
  configFile: false,
  logLevel: 'error',
})
process.stdout.write(JSON.stringify(await survey.survey()))
