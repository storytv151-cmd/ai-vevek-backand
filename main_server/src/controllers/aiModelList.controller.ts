import axios from "axios";
require("dotenv").config();

export const getAllAiModelsController = async (req: any, res: any) => {
  try {
    const response = await axios.get(`${process.env.GPTS_PORT}/models/all`, {
      headers: {
        Authorization: req.headers["authorization"],
      },
      params: req.query || {},
    });

    res.status(response.status).json(response.data);
  } catch (error: any) {
    console.error("Error while fetching AI models:", error);
    res
      .status(error?.status || 500)
      .json({ error: error?.response?.data?.message });
  }
};
