import express from "express";
import taskRoutes from "./routes/task.routes";
import sprintRoutes from "./routes/sprint.routes";
import projectRoutes from "./routes/project.routes";
import invitationRoutes from "./routes/invitation.routes";
import "./types/express";
const app = express();

app.use(express.json());
app.use("/tasks", taskRoutes);
app.use("/sprints", sprintRoutes);
app.use("/projects", projectRoutes);
app.use("/", invitationRoutes);
app.listen(3000, () => {
  console.log("🚀 Server running at http://localhost:3000");
});