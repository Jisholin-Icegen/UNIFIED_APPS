using System;
using System.Web.UI;

public partial class Master_WardMaster : Page
{
    protected void Page_Load(object sender, EventArgs e)
    {
        if (!IsPostBack)
        {
            hfUserId.Value = Session["UserID"] != null ? Session["UserID"].ToString() : string.Empty;
            hfUserName.Value = Session["UserName"] != null ? Session["UserName"].ToString() : string.Empty;
            hfUserRole.Value = Session["UserRole"] != null ? Session["UserRole"].ToString() : string.Empty;
        }
    }
}