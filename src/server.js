const config = require("./config");
const { createApp } = require("./app");

const { server, db } = createApp(config);

server.listen(config.port, () => {
  console.log(`Finance backend running on http://localhost:${config.port}`);
  if (db.storageMode === "file") {
    console.log(`Database mode: file (${db.filePath})`);
  } else {
    console.log("Database mode: in-memory fallback");
  }
  console.log("Default admin login is available from environment config.");
});
