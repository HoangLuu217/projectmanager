import express from "express";
import taskRoutes from "./routes/task.routes";
import sprintRoutes from "./routes/sprint.routes";
import "./types/express";

const app = express();

app.use(express.json());

app.use("/tasks", taskRoutes);
app.use("/sprints", sprintRoutes);

app.listen(3000, () => {
  console.log("🚀 Server running at http://localhost:3000");
});