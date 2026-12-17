// Desktop mode entry point for ImmoVia - standalone server runner
import { createServer } from 'node:http'
import { application } from './server.mjs'

const HOST = process.env.HOST || '127.0.0.1'
const PORT = Number.parseInt(process.env.PORT || '5173', 10)
const DB_PATH = process.env.DB_PATH || 'agency.sqlite'

async function startDesktop() {
  const { respond } = await application(DB_PATH, false)
  const server = createServer((req, res) => {
    respond(req, res).catch(err => {
      console.error('Handler error:', err.message)
      if (!res.headersSent) {
        res.statusCode = err.status || 500
        res.setHeader('Content-Type', 'application/json; charset=utf-8')
      }
      res.end(JSON.stringify({ error: err.message || 'Erreur interne.' }))
    })
  })
  server.listen(PORT, HOST, () => {
    console.log(`📂 Base de données: ${DB_PATH}`)
    console.log(`🌐 Serveur démarré: http://${HOST}:${PORT}`)
    console.log(`🚀 Mode bureau - arrêt avec Ctrl+C`)
  })
}

startDesktop().catch(err => {
  console.error('❌ Erreur de démarrage:', err.message)
  process.exit(1)
})