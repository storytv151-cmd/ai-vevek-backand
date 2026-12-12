import axios from "axios";
require("dotenv").config();

export const createTemplateController = async (req: any, res: any) => {
  try {
    const payload = req.body;
    const response = await axios.post(
      `${process.env.GPTS_PORT}/templates/`,
      payload,
      {
        headers: {
          Authorization: req.headers["authorization"],
          "Content-Type": "application/json",
        },
      }
    );

    res.status(response.status).json(response.data);
  } catch (error: any) {
    console.error("Error while creating template:", error);
    res
      .status(error?.status || error?.response?.status || 500)
      .json({ error: error?.response?.data?.message || error.message });
  }
};

export const getTemplatesController = async (req: any, res: any) => {
  try {
    const auth = req.headers["authorization"];
    const response = await axios.get(`${process.env.GPTS_PORT}/templates/`, {
      headers: auth ? { Authorization: auth } : {},
      params: req.query || {},
    });

    res.status(response.status).json(response.data);
  } catch (error: any) {
    console.error("Error while fetching templates:", error);
    res
      .status(error?.status || error?.response?.status || 500)
      .json({ error: error?.response?.data?.message || error.message });
  }
};
