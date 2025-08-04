async function healthcheck(app, client) {
  app.get('/health', async (req, res) => {
    try {
      const status = client ? await client.getConnectionState() : 'NO_CLIENT';

      res.status(200).json({
        status: 'ok',
        whatsapp: status,
        timestamp: new Date().toISOString()
      });
    } catch (err) {
      res.status(500).json({
        status: 'error',
        error: err.message,
        timestamp: new Date().toISOString()
      });
    }
  });
};

module.exports = { healthcheck };