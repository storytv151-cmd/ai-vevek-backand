import axios from "axios";
require("dotenv").config();

export const createGptsForUsersController = async (req: any, res: any) => {
  try {
    const payload = req.body;
    const response = await axios.post(
      `${process.env.GPTS_PORT}/gpts/create`,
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
    console.error("Error while creating GPT:", error);
    res
      .status(error?.status || 500)
      .json({ error: error?.response?.data?.message });
  }
};

export const getAllGptsForUsersController = async (req: any, res: any) => {
  try {
    const response = await axios.get(`${process.env.GPTS_PORT}/gpts/all`, {
      headers: {
        Authorization: req.headers["authorization"],
      },
      params: req.query || {},
    });

    res.status(response.status).json(response.data);
  } catch (error: any) {
    console.error("Error while fetching GPTs:", error);
    res
      .status(error?.status || 500)
      .json({ error: error?.response?.data?.message });
  }
};

export const searchGptsControllerOnMainServer = async (req: any, res: any) => {
  try {
    const response = await axios.get(`${process.env.GPTS_PORT}/gpts/search`, {
      headers: {
        Authorization: req.headers["authorization"],
      },
      params: req.query || {},
    });

    res.status(response.status).json(response.data);
  } catch (error: any) {
    console.error("Error while fetching GPTs:", error);
    res
      .status(error?.status || 500)
      .json({ error: error?.response?.data?.message });
  }
};

export const getGptByIdForUsersController = async (req: any, res: any) => {
  try {
    const { id } = req.params;
    const response = await axios.get(`${process.env.GPTS_PORT}/gpts/${id}`, {
      headers: {
        Authorization: req.headers["authorization"],
      },
    });

    res.status(response.status).json(response.data);
  } catch (error: any) {
    console.error("Error while fetching GPT by ID:", error);
    res
      .status(error?.status || 500)
      .json({ error: error?.response?.data?.message });
  }
};

export const updateGptByIdForUsersController = async (req: any, res: any) => {
  try {
    const { id } = req.params;
    const payload = req.body;
    const response = await axios.patch(
      `${process.env.GPTS_PORT}/gpts/${id}`,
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
    console.error("Error while updating GPT:", error);
    res
      .status(error?.status || 500)
      .json({ error: error?.response?.data?.message });
  }
};

export const deleteGptByIdForUsersController = async (req: any, res: any) => {
  try {
    const { id } = req.params;
    const response = await axios.delete(`${process.env.GPTS_PORT}/gpts/${id}`, {
      headers: {
        Authorization: req.headers["authorization"],
      },
    });

    res.status(response.status).json(response.data);
  } catch (error: any) {
    console.error("Error while deleting GPT:", error);
    res
      .status(error?.status || 500)
      .json({ error: error?.response?.data?.message });
  }
};

export const deleteAllGptsForUsersController = async (req: any, res: any) => {
  try {
    const response = await axios.delete(`${process.env.GPTS_PORT}/gpts/all`, {
      headers: {
        Authorization: req.headers["authorization"],
      },
    });

    res.status(response.status).json(response.data);
  } catch (error: any) {
    console.error("Error while deleting all GPTs:", error);
    res
      .status(error?.status || 500)
      .json({ error: error?.response?.data?.message });
  }
};

export const getAllCategoriesNamesController = async (req: any, res: any) => {
  try {
    const response = await axios.get(
      `${process.env.GPTS_PORT}/gpts/categories`,
      {
        headers: {
          Authorization: req.headers["authorization"],
        },
      }
    );

    res.status(response.status).json(response.data);
  } catch (error: any) {
    console.error("Error while fetching GPT categories:", error);
    res
      .status(error?.status || 500)
      .json({ error: error?.response?.data?.message });
  }
};

export const giveRatingAndReviewController = async (req: any, res: any) => {
  try {
    const payload = req.body;
    const response = await axios.post(
      `${process.env.GPTS_PORT}/gpts/rate-review`,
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
    console.error("Error while giving rating/review:", error);
    res
      .status(error?.status || 500)
      .json({ error: error?.response?.data?.message });
  }
};
