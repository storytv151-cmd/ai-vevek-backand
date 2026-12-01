import axios from "axios";
require("dotenv").config();

export const createSessionController = async (req: any, res: any) => {
  try {
    let payload = req.body;
    let response = await axios.post(
      `${process.env.MESSAGE_PORT}/session/create`,
      payload,
      {
        headers: {
          Authorization: req.headers["authorization"],
          "Content-Type": "application/json",
        },
      }
    );

    const session = response.data;

    return res.status(response.status).json(session);
  } catch (error) {
    console.error("Error while fetching session", error);
    res
      .status(error?.status || 500)
      .json({ message: error?.response?.data?.message });
  }
};

export const getAllSessionController = async (req: any, res: any) => {
  try {
    let response = await axios.get(`${process.env.MESSAGE_PORT}/session/all`, {
      headers: {
        Authorization: req.headers["authorization"],
      },
      params: req.query || {},
    });

    const session = response.data;

    return res.status(response.status).json(session);
  } catch (error) {
    console.error("Error while fetching session", error);
    res
      .status(error?.status || 500)
      .json({ message: error?.response?.data?.message });
  }
};

export const searchSessionController = async (req: any, res: any) => {
  try {
    let response = await axios.get(
      `${process.env.MESSAGE_PORT}/session/search`,
      {
        headers: {
          Authorization: req.headers["authorization"],
        },
        params: req.query || {},
      }
    );

    const session = response.data;

    return res.status(response.status).json(session);
  } catch (error) {
    console.error("Error while fetching session", error);
    res
      .status(error?.status || 500)
      .json({ message: error?.response?.data?.message });
  }
};

export const updateSessionController = async (req: any, res: any) => {
  try {
    let sessionId = req.params.sessionId;
    let payload = req.body;
    let response = await axios.patch(
      `${process.env.MESSAGE_PORT}/session/update/${sessionId}`,
      payload,
      {
        headers: {
          Authorization: req.headers["authorization"],
          "Content-Type": "application/json",
        },
      }
    );

    const session = response.data;

    return res.status(response.status).json(session);
  } catch (error) {
    console.error("Error while fetching session", error);
    res
      .status(error?.status || 500)
      .json({ message: error?.response?.data?.message });
  }
};

export const deleteSessionController = async (req: any, res: any) => {
  try {
    let sessionId = req.params.sessionId;
    let response = await axios.delete(
      `${process.env.MESSAGE_PORT}/session/delete/${sessionId}`,
      {
        headers: {
          Authorization: req.headers["authorization"],
          "Content-Type": "application/json",
        },
      }
    );

    const session = response.data;

    return res.status(response.status).json(session);
  } catch (error) {
    console.error("Error while fetching session", error);
    res
      .status(error?.status || 500)
      .json({ message: error?.response?.data?.message });
  }
};

export const deleteAllSessionController = async (req: any, res: any) => {
  try {
    let response = await axios.delete(
      `${process.env.MESSAGE_PORT}/session/delete/all`,
      {
        headers: {
          Authorization: req.headers["authorization"],
          "Content-Type": "application/json",
        },
      }
    );

    const session = response.data;

    return res.status(response.status).json(session);
  } catch (error) {
    console.error("Error while fetching session", error);
    res
      .status(error?.status || 500)
      .json({ message: error?.response?.data?.message });
  }
};

export const addSessionInArchiveController = async (req: any, res: any) => {
  try {
    let sessionId = req.params.sessionId;
    let response = await axios.patch(
      `${process.env.MESSAGE_PORT}/session/archive/add/${sessionId}`,
      {},
      {
        headers: {
          Authorization: req.headers["authorization"],
          "Content-Type": "application/json",
        },
      }
    );

    const session = response.data;

    return res.status(response.status).json(session);
  } catch (error) {
    console.error("Error while fetching session", error);
    res
      .status(error?.status || 500)
      .json({ message: error?.response?.data?.message });
  }
};

export const deleteSessionFromArchiveController = async (
  req: any,
  res: any
) => {
  try {
    let sessionId = req.params.sessionId;
    let response = await axios.delete(
      `${process.env.MESSAGE_PORT}/session/archive/remove/${sessionId}`,
      {
        headers: {
          Authorization: req.headers["authorization"],
          "Content-Type": "application/json",
        },
      }
    );

    const session = response.data;

    return res.status(response.status).json(session);
  } catch (error) {
    console.error("Error while fetching session", error);
    res
      .status(error?.status || 500)
      .json({ message: error?.response?.data?.message });
  }
};

export const getAllArchivedSessionController = async (req: any, res: any) => {
  try {
    let response = await axios.get(
      `${process.env.MESSAGE_PORT}/session/archive/all`,
      {
        headers: {
          Authorization: req.headers["authorization"],
        },
        params: req.query || {},
      }
    );

    const session = response.data;

    return res.status(response.status).json(session);
  } catch (error) {
    console.error("Error while fetching session", error);
    res
      .status(error?.status || 500)
      .json({ message: error?.response?.data?.message });
  }
};

export const searchArchivedSessionController = async (req: any, res: any) => {
  try {
    let response = await axios.get(
      `${process.env.MESSAGE_PORT}/session/archive/search`,
      {
        headers: {
          Authorization: req.headers["authorization"],
        },
        params: req.query || {},
      }
    );

    const session = response.data;

    return res.status(response.status).json(session);
  } catch (error) {
    console.error("Error while fetching session", error);
    res
      .status(error?.status || 500)
      .json({ message: error?.response?.data?.message });
  }
};
