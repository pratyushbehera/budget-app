import { useEffect } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useCategory } from "../../services/categoryApi";
import { setCategory } from "../store/categorySlice";

export function CategoryProvider({ children }) {
  const dispatch = useDispatch();
  const { user } = useSelector((state) => state.auth);
  const { data: categoryList } = useCategory(user?._id);

  useEffect(() => {
    if (categoryList) {
      dispatch(setCategory(categoryList));
    }
  }, [categoryList, user, dispatch]);


  return <>{children}</>;
}
