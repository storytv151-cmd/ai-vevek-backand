import axios from "axios";
require("dotenv").config();

export const createProjectController = async (req: any, res: any) => {
  try {
    let payload = req.body;
    let response = await axios.post(
      `${process.env.MESSAGE_PORT}/project/create`,
      payload,
      {
        headers: {
          Authorization: req.headers["authorization"],
          "Content-Type": "application/json",
        },
      }
    );

    const project = response.data;

    return res.status(response.status).json(project);
  } catch (error) {
    console.error("Error while fetching project", error);
    res.status(error?.status || 500).json({
      error:
        error?.response?.data?.message ||
        error?.response?.message ||
        error.message,
    });
  }
};

export const getAllProjectsController = async (req: any, res: any) => {
  try {
    let response = await axios.get(`${process.env.MESSAGE_PORT}/project/all`, {
      headers: {
        Authorization: req.headers["authorization"],
      },
      params: req.query || {},
    });

    const project = response.data;

    return res.status(response.status).json(project);
  } catch (error) {
    console.error("Error while fetching project", error);
    res
      .status(error?.status || 500)
      .json({ error: error?.response?.data?.message });
  }
};

export const updateProjectController = async (req: any, res: any) => {
  try {
    let projectId = req.params.projectId;
    let payload = req.body;
    let response = await axios.patch(
      `${process.env.MESSAGE_PORT}/project/update/${projectId}`,
      payload,
      {
        headers: {
          Authorization: req.headers["authorization"],
          "Content-Type": "application/json",
        },
      }
    );

    const project = response.data;

    return res.status(response.status).json(project);
  } catch (error) {
    console.error("Error while fetching project", error);
    res
      .status(error?.status || 500)
      .json({ error: error?.response?.data?.message });
  }
};

export const deleteProjectController = async (req: any, res: any) => {
  try {
    let projectId = req.params.projectId;
    let response = await axios.delete(
      `${process.env.MESSAGE_PORT}/project/delete/${projectId}`,
      {
        headers: {
          Authorization: req.headers["authorization"],
          "Content-Type": "application/json",
        },
      }
    );

    const project = response.data;

    return res.status(response.status).json(project);
  } catch (error) {
    console.error("Error while fetching project", error);
    res
      .status(error?.status || 500)
      .json({ error: error?.response?.data?.message });
  }
};

export const addSessionsToProjectController = async (req: any, res: any) => {
  try {
    let projectId = req.params.projectId;
    let payload = req.body;
    let response = await axios.patch(
      `${process.env.MESSAGE_PORT}/project/add-sessions/${projectId}`,
      payload,
      {
        headers: {
          Authorization: req.headers["authorization"],
          "Content-Type": "application/json",
        },
      }
    );

    const project = response.data;

    return res.status(response.status).json(project);
  } catch (error) {
    console.error("Error while fetching project", error);
    res
      .status(error?.status || 500)
      .json({ error: error?.response?.data?.message });
  }
};

export const removeSessionsToProjectController = async (req: any, res: any) => {
  try {
    let projectId = req.params.projectId;
    let payload = req.body;
    let response = await axios.patch(
      `${process.env.MESSAGE_PORT}/project/remove-sessions/${projectId}`,
      payload,
      {
        headers: {
          Authorization: req.headers["authorization"],
          "Content-Type": "application/json",
        },
      }
    );

    const project = response.data;

    return res.status(response.status).json(project);
  } catch (error) {
    console.error("Error while fetching project", error);
    res
      .status(error?.status || 500)
      .json({ error: error?.response?.data?.message });
  }
};

export const removePdfToProjectController = async (req: any, res: any) => {
  try {
    let projectId = req.params.projectId;
    let payload = req.body;
    let response = await axios.patch(
      `${process.env.MESSAGE_PORT}/project/remove-pdf/${projectId}`,
      payload,
      {
        headers: {
          Authorization: req.headers["authorization"],
          "Content-Type": "application/json",
        },
      }
    );

    const project = response.data;

    return res.status(response.status).json(project);
  } catch (error) {
    console.error("Error while fetching project", error);
    res
      .status(error?.status || 500)
      .json({ error: error?.response?.data?.message });
  }
};
