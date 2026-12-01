import axios from "axios";
require("dotenv").config();

export const createMemorableController = async (req: any, res: any) => {
  try {
    let payload = req.body;
    let response = await axios.post(
      `${process.env.MEMORABLE_PORT}/memorable/`,
      payload,
      {
        headers: {
          Authorization: req.headers["authorization"],
          "Content-Type": "application/json",
        },
      }
    );

    const memorable = response.data;

    return res.status(response.status).json(memorable);
  } catch (error) {
    console.error("Error while fetching memorable", error);
    res
      .status(error?.status || 500)
      .json({ error: error?.response?.data?.message });
  }
};

export const getAllMemorableMessagesController = async (req: any, res: any) => {
  try {
    let response = await axios.get(
      `${process.env.MEMORABLE_PORT}/memorable/get-messages`,
      {
        headers: {
          Authorization: req.headers["authorization"],
          "Content-Type": "application/json",
        },
      }
    );

    const memorable = response.data;

    return res.status(response.status).json(memorable);
  } catch (error) {
    console.error("Error while fetching memorable", error);
    res
      .status(error?.status || 500)
      .json({ error: error?.response?.data?.message });
  }
};

export const createManualReminderController = async (req: any, res: any) => {
  try {
    let payload = req.body;
    let response = await axios.post(
      `${process.env.MEMORABLE_PORT}/memorable/manual/reminder`,
      payload,
      {
        headers: {
          Authorization: req.headers["authorization"],
          "Content-Type": "application/json",
        },
      }
    );

    const memorable = response.data;

    return res.status(response.status).json(memorable);
  } catch (error) {
    console.error("Error while fetching memorable", error);
    res
      .status(error?.status || 500)
      .json({ error: error?.response?.data?.message });
  }
};

export const updateReminderController = async (req: any, res: any) => {
  try {
    let { id } = req.params;
    let payload = req.body;
    let response = await axios.patch(
      `${process.env.MEMORABLE_PORT}/memorable/reminder/${id}`,
      payload,
      {
        headers: {
          Authorization: req.headers["authorization"],
          "Content-Type": "application/json",
        },
      }
    );

    const memorable = response.data;

    return res.status(response.status).json(memorable);
  } catch (error) {
    console.error("Error while fetching memorable", error);
    res
      .status(error?.status || 500)
      .json({ error: error?.response?.data?.message });
  }
};

export const deleteReminderController = async (req: any, res: any) => {
  try {
    let { id } = req.params;
    let response = await axios.delete(
      `${process.env.MEMORABLE_PORT}/memorable/reminder/${id}`,
      {
        headers: {
          Authorization: req.headers["authorization"],
          "Content-Type": "application/json",
        },
      }
    );

    const memorable = response.data;

    return res.status(response.status).json(memorable);
  } catch (error) {
    console.error("Error while fetching memorable", error);
    res
      .status(error?.status || 500)
      .json({ error: error?.response?.data?.message });
  }
};

export const getAllMemorableController = async (req: any, res: any) => {
  try {
    const { filter, sort } = req.query;
    let response = await axios.get(
      `${process.env.MEMORABLE_PORT}/memorable/all-reminder?filter=${filter}&sort=${sort}`,
      {
        headers: {
          Authorization: req.headers["authorization"],
        },
        params: req.query || {},
      }
    );

    const memorable = response.data;

    return res.status(response.status).json(memorable);
  } catch (error) {
    console.error("Error while fetching memorable", error);
    res
      .status(error?.status || 500)
      .json({ error: error?.response?.data?.message });
  }
};

export const getMonthWiseMemorableController = async (req: any, res: any) => {
  try {
    let { month, year } = req.params;
    let response = await axios.get(
      `${process.env.MEMORABLE_PORT}/memorable/reminder/${month}/${year}`,
      {
        headers: {
          Authorization: req.headers["authorization"],
        },
      }
    );

    const memorable = response.data;

    return res.status(response.status).json(memorable);
  } catch (error) {
    console.error("Error while fetching memorable", error);
    res
      .status(error?.status || 500)
      .json({ error: error?.response?.data?.message });
  }
};

export const getReminderDashboardController = async (req: any, res: any) => {
  try {
    let response = await axios.get(
      `${process.env.MEMORABLE_PORT}/memorable/reminder/dashboard`,
      {
        headers: {
          Authorization: req.headers["authorization"],
        },
      }
    );

    const memorable = response.data;

    return res.status(response.status).json(memorable);
  } catch (error) {
    console.error("Error while fetching memorable", error);
    res
      .status(error?.status || 500)
      .json({ error: error?.response?.data?.message });
  }
};

export const getSearchReminderController = async (req: any, res: any) => {
  try {
    let { query } = req.query;
    let response = await axios.get(
      `${process.env.MEMORABLE_PORT}/memorable/reminder/search?query=${query}`,
      {
        headers: {
          Authorization: req.headers["authorization"],
        },
      }
    );

    const memorable = response.data;

    return res.status(response.status).json(memorable);
  } catch (error) {
    console.error("Error while fetching memorable", error);
    res
      .status(error?.status || 500)
      .json({ error: error?.response?.data?.message });
  }
};

export const createManualTodoListController = async (req: any, res: any) => {
  try {
    let payload = req.body;
    let response = await axios.post(
      `${process.env.MEMORABLE_PORT}/memorable/manual/todo`,
      payload,
      {
        headers: {
          Authorization: req.headers["authorization"],
          "Content-Type": "application/json",
        },
      }
    );

    const memorable = response.data;

    return res.status(response.status).json(memorable);
  } catch (error) {
    console.error("Error while fetching memorable", error);
    res
      .status(error?.status || 500)
      .json({ error: error?.response?.data?.message });
  }
};

export const getAllTodoListController = async (req: any, res: any) => {
  try {
    let response = await axios.get(
      `${process.env.MEMORABLE_PORT}/memorable/todo`,
      {
        headers: {
          Authorization: req.headers["authorization"],
        },
        params: req.query || {},
      }
    );

    const memorable = response.data;

    return res.status(response.status).json(memorable);
  } catch (error) {
    console.error("Error while fetching memorable", error);
    res
      .status(error?.status || 500)
      .json({ error: error?.response?.data?.message });
  }
};

export const updateTodoListController = async (req: any, res: any) => {
  try {
    let { id } = req.params;
    let payload = req.body;
    let response = await axios.patch(
      `${process.env.MEMORABLE_PORT}/memorable/todo/${id}`,
      payload,
      {
        headers: {
          Authorization: req.headers["authorization"],
          "Content-Type": "application/json",
        },
      }
    );
    const memorable = response.data;

    return res.status(response.status).json(memorable);
  } catch (error) {
    console.error("Error while fetching memorable", error);
    res
      .status(error?.status || 500)
      .json({ error: error?.response?.data?.message });
  }
};

export const updateTodoListTitleController = async (req: any, res: any) => {
  try {
    let payload = req.body;
    let response = await axios.patch(
      `${process.env.MEMORABLE_PORT}/memorable/todo/title`,
      payload,
      {
        headers: {
          Authorization: req.headers["authorization"],
          "Content-Type": "application/json",
        },
      }
    );
    const memorable = response.data;

    return res.status(response.status).json(memorable);
  } catch (error) {
    console.error("Error while fetching memorable", error);
    res
      .status(error?.status || 500)
      .json({ error: error?.response?.data?.message });
  }
};

export const reorderTodoTitleController = async (req: any, res: any) => {
  try {
    let payload = req.body;
    let response = await axios.patch(
      `${process.env.MEMORABLE_PORT}/memorable/todo/reorder`,
      payload,
      {
        headers: {
          Authorization: req.headers["authorization"],
          "Content-Type": "application/json",
        },
      }
    );
    const memorable = response.data;

    return res.status(response.status).json(memorable);
  } catch (error) {
    console.error("Error while fetching memorable", error);
    res
      .status(error?.status || 500)
      .json({ error: error?.response?.data?.message });
  }
};

export const removeDescriptionTodoListController = async (
  req: any,
  res: any
) => {
  try {
    let payload = req.body;
    let response = await axios.patch(
      `${process.env.MEMORABLE_PORT}/memorable/todo/remove/description`,
      payload,
      {
        headers: {
          Authorization: req.headers["authorization"],
          "Content-Type": "application/json",
        },
      }
    );
    const memorable = response.data;

    return res.status(response.status).json(memorable);
  } catch (error) {
    console.error("Error while fetching memorable", error);
    res
      .status(error?.status || 500)
      .json({ error: error?.response?.data?.message });
  }
};

export const deleteTodoListController = async (req: any, res: any) => {
  try {
    let { id } = req.params;
    let response = await axios.delete(
      `${process.env.MEMORABLE_PORT}/memorable/todo/${id}`,
      {
        headers: {
          Authorization: req.headers["authorization"],
          "Content-Type": "application/json",
        },
      }
    );

    const memorable = response.data;

    return res.status(response.status).json(memorable);
  } catch (error) {
    console.error("Error while fetching memorable", error);
    res
      .status(error?.status || 500)
      .json({ error: error?.response?.data?.message });
  }
};

export const deleteAllTodosController = async (req: any, res: any) => {
  try {
    let { title } = req.params;
    let response = await axios.delete(
      `${process.env.MEMORABLE_PORT}/memorable/todo/all/${title}`,
      {
        headers: {
          Authorization: req.headers["authorization"],
          "Content-Type": "application/json",
        },
      }
    );
    const memorable = response.data;

    return res.status(response.status).json(memorable);
  } catch (error) {
    console.error("Error while fetching memorable", error);
    res
      .status(error?.status || 500)
      .json({ error: error?.response?.data?.message });
  }
};
