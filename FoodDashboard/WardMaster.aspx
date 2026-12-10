<%@ Page Language="C#" AutoEventWireup="true" CodeFile="WardMaster.aspx.cs" Inherits="Master_WardMaster" EnableEventValidation="false" %>

<html lang="en">
<head>
    <title>Ward Master | DIAL50</title>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <link rel="icon" href="../favicon.png" />
    <link rel="stylesheet" type="text/css" href="../css/bootstrap.min.css" />
    <link rel="stylesheet" type="text/css" href="../css/sumoselect.min.css" />
    <link rel="stylesheet" href="../fontawesome/css/all.min.css" />
    <link rel="stylesheet" type="text/css" href="../css/style.css" />
    <link rel="stylesheet" type="text/css" href="../css/WardMaster.css" />
    <link href="../css/changepwd.css" rel="stylesheet" />
    <script src="../js/jquery-3.6.4.min.js" type="text/javascript"></script>
    <script src="../js/WardMaster.js" type="text/javascript"></script>
    <script src="../js/aes.js" type="text/javascript"></script>
    <script src="../js/bulk.js" type="text/javascript"></script>
    <script src="../js/ChangePassword.js" type="text/javascript"></script>

    <telerik:RadCodeBlock ID="RadCodeBlock" runat="server">
        <script type="text/javascript">
            var hurl = '<%=ConfigurationManager.AppSettings["HTTP"].ToString() %>' + '://' + '<%=ConfigurationManager.AppSettings["EPEServer"].ToString() %>' + ':' + '<%=ConfigurationManager.AppSettings["AppPort"].ToString() %>' + "/FoodDashboard/",
                urlPageValidation = '<%=ConfigurationManager.AppSettings["HTTP"].ToString() %>' + '://' + '<%=ConfigurationManager.AppSettings["EPEServer"].ToString() %>' + ':' + '<%=ConfigurationManager.AppSettings["AppPort"].ToString() %>' + "/MasterPage/Service/Service.aspx?",
                CryptoKey = '<%=ConfigurationManager.AppSettings["CryptoKey"].ToString() %>',
                CryptoPwd = '<%=ConfigurationManager.AppSettings["CryptoIV"].ToString() %>',
                ConProtocol = '<%=ConfigurationManager.AppSettings["HTTP"].ToString() %>';
            var API_URL = hurl;
            var currentUser = {
                userId: '<%=Session["UserID"] != null ? Session["UserID"].ToString() : "" %>',
                userName: '<%=Session["UserName"] != null ? Session["UserName"].ToString() : "System Administrator" %>',
                userRole: '<%=Session["UserRole"] != null ? Session["UserRole"].ToString() : "Super Admin" %>'
            };

            $(document).ready(function () {
                if (typeof InitChangePassword === 'function') {
                    InitChangePassword();
                }

                var userName = sessionStorage.getItem('NAME') || '';
                var userRole = sessionStorage.getItem('ROLENAME') || '';

                $('#spndepNursname').text(userName);
                $('#spnUserTypeLabel').text(userRole);
                $('#spanUserName').text(userName);
                $('#hfUserName').val(userName);
                $('#hfUserRole').val(userRole);

                bindWardEvents();
                LoadFloorsForWard();
                LoadLocationsForWard();
                LoadWardMaster("1");
                LoadNotifications();
            });
        </script>
    </telerik:RadCodeBlock>
</head>
<body>
    <form id="form1" runat="server">
        <telerik:RadScriptManager ID="RadScriptManager" runat="server"></telerik:RadScriptManager>

        <asp:HiddenField ID="hfUserId" runat="server" ClientIDMode="Static" />
        <asp:HiddenField ID="hfUserRole" runat="server" ClientIDMode="Static" />
        <asp:HiddenField ID="hfUserName" runat="server" ClientIDMode="Static" />
        <asp:HiddenField ID="hfWardId" runat="server" ClientIDMode="Static" />

        <div id="tutorialPopup" class="tutorial-overlay">
            <div class="tutorial-dialog">
                <div class="tutorial-dialog-header">
                    <div class="tutorial-title-group">
                        <div class="tutorial-q-badge">?</div>
                        <div>
                            <h3>Video Tutorial</h3>
                            <p>A quick walkthrough of Ward Master</p>
                        </div>
                    </div>
                    <button type="button" id="closeTutorial" class="tutorial-close-btn">&#10005;</button>
                </div>
                <div class="tutorial-video-stage">
                    <video id="tutorialVideo" controls preload="metadata">
                        <source src="/videos/AdminTutorial.mp4" type="video/mp4">
                        Your browser does not support the video tag.
                    </video>
                </div>
            </div>
        </div>

        <script>
            (function () {
                function initTutorialPopup() {
                    var popup = document.getElementById("tutorialPopup");
                    var video = document.getElementById("tutorialVideo");
                    var watch = document.getElementById("watchTutorial");
                    var close = document.getElementById("closeTutorial");

                    if (!popup || !watch || !close) return;

                    watch.addEventListener("click", function () {
                        popup.style.display = "flex";
                        if (video) {
                            video.currentTime = 0;
                            setTimeout(function () {
                                video.play().catch(function () { });
                            }, 50);
                        }
                    });

                    function closeTutorial() {
                        popup.style.display = "none";
                        if (video) {
                            video.pause();
                            video.currentTime = 0;
                        }
                    }

                    close.addEventListener("click", closeTutorial);

                    popup.addEventListener("click", function (e) {
                        if (e.target === popup) closeTutorial();
                    });

                    document.addEventListener("keydown", function (e) {
                        if (e.key === "Escape" && popup.style.display === "flex") {
                            closeTutorial();
                        }
                    });
                }

                if (document.readyState === "loading") {
                    document.addEventListener("DOMContentLoaded", initTutorialPopup);
                } else {
                    initTutorialPopup();
                }
            })();
        </script>

        <div id="loader" class="loader-wrapper">
            <img src="../images/Traczo.svg" alt="Traczo">
        </div>

        <div class="main-wrapper">
            <div class="main-screen-wrap">
                <div class="main-screen-inner">

                    <div class="screen-left-panel">
                        <div class="screen-left-sticky">
                            <div>
                                <div class="traczo-logo">
                                    <a href="../Index/Index.aspx">
                                        <img src="../images/Traczo.svg" alt="Traczo">
                                    </a>
                                </div>
                                <div class="hospital-img">
                                    <img src="../images/hospitaleq.jpg" alt="Hospital">
                                </div>
                                <div class="hospital-title">
                                    <h5>Welcome</h5>
                                    <h6>Burjeel Medical City (BMC)</h6>
                                    <p>Jubilee Hills, Hyderabad</p>
                                </div>
                                <div class="left-panel-menu">
                                    <ul>
                                        <li><a href="../Index/Index.aspx"><span><img src="../images/home.png" alt="Home"></span> Home</a></li>
                                        <li><a href="#" onclick="redirectFloorwiseTrac()"><span><img src="../images/world-map.png" alt="Map"></span> Map</a></li>
                                        <li><a href="../Track/TrackNew.aspx"><span><img src="../images/doc.png" alt="Track"></span> Track</a></li>
                                        <li><a href="../Reports/Report.aspx"><span><img src="../images/clipboard.png" alt="Reports"></span> Reports</a></li>
                                        <li><a href="../Planner/Planner.aspx"><span><img src="../images/spiral-calendar.png" alt="Planner"></span> Planner</a></li>
                                        <li><a href="../Master/Porter.aspx"><span><img src="../images/porter-master.png" alt="Porter Master"></span> Operative Master</a></li>
                                        <li><a href="../Master/Category.aspx"><span><img src="../images/category-master.png" alt="Task Types"></span> Task Types</a></li>
                                        <li><a href="../Master/Locations.aspx"><span><img src="../images/location.png" alt="Location Master"></span> Location Master</a></li>
                                        <li class="current-menu-item"><a href="../Master/WardMaster.aspx"><span><img src="../images/location.png" alt="Ward Master"></span> Ward Master</a></li>
                                        <li><a onclick="javascript:Bulk();" href="#"><span><img src="../images/upload-task.png" alt="Upload Tasks"></span> Upload Tasks</a></li>
                                        <li><a href="../Master/Group.aspx"><span><img src="../images/group-master.png" alt="Group Master"></span> Group Master</a></li>
                                        <li><a href="../Master/Remarks.aspx"><span><img src="../images/memo.png" alt="Remarks Master"></span> Remarks Master</a></li>
                                        <li><a href="../Master/Equipment.aspx"><span><img src="../images/Equipment.png" alt="Equipment Master"></span> Equipment Master</a></li>
                                        <li><a href="../Master/Department.aspx"><span><img src="../images/location.png" alt="Department Master"></span> Department Master</a></li>
                                        <li><a href="../Master/Users.aspx"><span><img src="../images/porter-master.png" alt="User Master"></span> User Master</a></li>
                                        <li><a href="../Master/Roles.aspx"><span><img src="../images/UserRole.png" alt="Role Master"></span> Role Master</a></li>
                                        <li><a href="../Master/PerformLogs.aspx"><span><img src="../images/priority.png" alt="Perform Logs"></span> P3rform Logs</a></li>
                                        <li><a href="../RequestFood/FoodRequest.aspx"><span><img src="../images/UserRole.png" alt="Food Request"></span> Food Request</a></li>
                                        <li><a href="../Master/Break.aspx"><span><img src="../images/Break.png" alt="Breaks"></span> Breaks</a></li>
                                        <li><a href="../FoodDashboard/DietTypeManagement.aspx"><span><img src="../images/DIETS.png" alt="Diet Types"></span> Diet Types</a></li>
                                        <li><a href="../FoodDashboard/MenuMaster.aspx"><span><img src="../images/MENUS.png" alt="Menu Master"></span> Menu Master</a></li>
                                        <li><a href="../FoodDashboard/PatientDietAssignment.aspx"><span><img src="../images/PATIENTS.png" alt="Patient"></span> Patient</a></li>
                                        <li><a href="../FoodDashboard/Kitchen.aspx"><span><img src="../images/KITCHENS.png" alt="Kitchen"></span> Kitchen</a></li>
                                        <li><a href="../FoodDashboard/Orders.aspx"><span><img src="../images/Orders.png" alt="Orders"></span> Orders</a></li>
                                        <li><a href="../FoodDashboard/PreOrderSheets.aspx"><span><img src="../images/PreOrderSheets.png" alt="Pre-Order Sheets"></span> Pre-Order Sheets</a></li>
                                        <li><a href="../FoodDashboard/MenuDocket.aspx"><span><img src="../images/MenuDocket.png" alt="Menu Docket"></span> Menu Docket</a></li>
                                        <li><a href="../FoodDashboard/Deliveries.aspx"><span><img src="../images/Deliveries.png" alt="Deliveries"></span> Deliveries</a></li>
                                        <li><a href="../FoodDashboard/Dashboard.aspx"><span><img src="../images/Dashboard.png" alt="Dashboard"></span> Dashboard</a></li>
                                        <li><a href="../FoodDashboard/UserManagement.aspx"><span><img src="../images/UserManagement.png" alt="UserManagement"></span>User Management</a></li>
                                        <li><a href="../FoodDashboard/PatientSatisfaction.aspx"><span><img src="../images/PatientSatisfaction.png" alt="PatientSatisfaction"></span>Patient Satisfaction</a></li>
                                        <li><a href="../FoodDashboard/KitchenOrderReport.aspx"><span><img src="../images/KitchenOrderReport.png" alt="OrderReport"></span> OrderReport</a></li>
                                        <li><a href="../FoodDashboard/MyStation.aspx"><span><img src="../images/MyStation.png" alt="MyStation"></span> MyStation</a></li>
                                        <li><a href="../FoodDashboard/DeliveryMaster.aspx"><span><img src="../images/DeliveryTrack.png" alt="Delivery Master"></span> Delivery Master</a></li>
                                        <li><a href="../FoodDashboard/Assembler.aspx"><span><img src="../images/Assembler.png" alt="Assembler"></span> Assembler</a></li>
                                        <li><a href="../FoodDashboard/DischargeFeedback.aspx"><span><img src="../images/DischargeFeedback.png" alt="Discharge Feedback"></span> Discharge Feedback</a></li>
                                        <li><a href="../FoodDashboard/ServingMaster.aspx"><span><img src="../images/ServingMaster.png" alt="Serving Master"></span> Serving Master</a></li>
                                        <li><a href="../FoodDashboard/AuditLog.aspx"><span><img src="../images/AuditLog.png" alt="AuditLog"></span>Audit Log</a></li>
                                        <li><a href="../FoodDashboard/Quality.aspx"><span><img src="../images/Quality.png" alt="Quality"></span> Quality</a></li>
                                    </ul>
                                </div>
                            </div>
                            <br />
                            <br />
                            <br />
                            <div>
                                <div class="profile-link" onmouseover="HoverOpenSideBar()" onmouseout="OutOpenSideBar()">
                                    <div class="profile-img"></div>
                                    <div class="profile-designation">
                                        <h6><span id="spanUserName"></span>
                                            <br />
                                            <br />
                                            <span style="text-decoration: underline; font-size: 12px;">Log out</span>
                                        </h6>
                                    </div>
                                    <a href="../login.aspx" class="stretched-link"></a>
                                    <img src="../images/User.png" class="ImgUser" onmouseover="HoverOpenSideBar()" alt="Profile" />
                                    <div class="DivPassword" id="DivPassword" style="display: none" align="left">
                                        <ul class='Pmenu'>
                                            <li><a onclick="ChangePassword();">Change Password</a></li>
                                        </ul>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>

                    <div class="screen-right-panel ward-master-page">

                        <div class="user-pill-bar">
                            <div class="user-pill-card">
                                <div class="user-pill-meta">
                                    <span class="user-pill-name" id="spndepNursname"></span>
                                    <span class="user-pill-role" id="spnUserTypeLabel"></span>
                                </div>
                                <div class="user-pill-divider"></div>
                                <div class="notification-bell" id="notificationBell">
                                    <img src="../images/bell-icon.png" alt="Notifications" class="bell-icon" />
                                    <span class="notification-badge" id="notificationCount">0</span>
                                </div>
                                <a href="../login.aspx" title="Logout" class="user-pill-logout">
                                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                                        <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"></path>
                                        <polyline points="16 17 21 12 16 7"></polyline>
                                        <line x1="21" y1="12" x2="9" y2="12"></line>
                                    </svg>
                                    Logout
                                </a>
                            </div>
                        </div>

                        <div class="notification-wrapper">
                            <div class="notification-dropdown" id="notificationDropdown">
                                <div class="notification-header">
                                    <h6>Notifications</h6>
                                    <button type="button" class="mark-all-read" id="markAllRead">
                                        <img src="../images/check-double-icon.png" alt="Mark all as read" class="check-icon" />
                                        Mark all as read
                                    </button>
                                </div>
                                <div class="notification-list" id="notificationList">
                                    <div class="notification-loading">Loading...</div>
                                </div>
                            </div>
                        </div>

                        <div class="ward-header">
                            <div class="ward-header-left">
                                <h1>
                                    <span>Ward Master</span>
                                    <button type="button" id="watchTutorial" class="btn-info-pill" title="Ward Master Info">
                                        <svg viewBox="0 0 24 24" fill="none">
                                            <circle cx="12" cy="12" r="9" stroke="currentColor" stroke-width="2.5" />
                                            <path d="M12 10.5V16" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" />
                                            <circle cx="12" cy="7.5" r="1.4" fill="currentColor" />
                                        </svg>
                                        <span>Info</span>
                                    </button>
                                </h1>
                                <p>
                                    Configure hospital wards, short codes, floor mappings, and room locations.
                                    <span id="wardCountText">0 of 0 wards</span>
                                </p>
                            </div>

                            <div class="ward-header-right">
                                <button type="button" class="btn-ward-add" id="btnAddWard">
                                    <i class="fa fa-plus"></i>
                                    Add Ward
                                </button>
                                <button type="button" class="btn-refresh" id="btnRefresh" title="Refresh">
                                    <img src="../images/refresh-icon.png" alt="Refresh" class="refresh-icon" />
                                    <span class="refresh-text">Refresh</span>
                                </button>
                            </div>
                        </div>

                        <div class="ward-filter-bar">
                            <div class="filter-group filter-group-search">
                                <label for="txtWardSearch" class="filter-label">Search Ward</label>
                                <div class="filter-search">
                                    <span class="search-icon"></span>
                                    <input type="text" id="txtWardSearch" autocomplete="off" placeholder="Ward name, code, type, floor, location..." />
                                </div>
                            </div>
                            <div class="filter-group">
                                <label for="btnWardStatusFilter" class="filter-label">Status</label>
                                <div class="ward-filter-dropdown" id="wardStatusFilterBox">
                                    <input type="hidden" id="ddlWardStatusFilter" value="1" />
                                    <button type="button" class="ward-filter-trigger" id="btnWardStatusFilter">
                                        <span id="txtWardStatusLabel">Active</span>
                                        <span class="dropdown-caret">&#9662;</span>
                                    </button>
                                    <div class="ward-filter-menu" id="wardStatusFilterMenu">
                                        <div class="ward-filter-option selected" data-value="1" data-label="Active">Active</div>
                                        <div class="ward-filter-option" data-value="0" data-label="Inactive">Inactive</div>
                                        <div class="ward-filter-option" data-value="" data-label="All Statuses">All Statuses</div>
                                    </div>
                                </div>
                            </div>
                            <div class="filter-group">
                                <label class="filter-label filter-label-spacer">Reset</label>
                                <button type="button" id="btnResetWardFilters" class="btn-reset-filters" onclick="ResetWardFilters();">
                                    <i class="fa fa-rotate-left"></i>
                                    Reset
                                </button>
                            </div>
                        </div>

                        <div class="ward-table-wrapper">
                            <table class="ward-table">
                                <thead>
                                    <tr>
                                        <th>Ward Name</th>
                                        <th>Description</th>
                                        <th>Ward Code</th>
                                        <th>Floors</th>
                                        <th>Locations</th>
                                        <th>Status</th>
                                        <th style="width: 90px;">Action</th>
                                    </tr>
                                </thead>
                                <tbody id="tblWardBody">
                                    <tr>
                                        <td colspan="7" class="empty-ward-cell">
                                            <i class="fa fa-spinner fa-spin"></i> Loading Wards...
                                        </td>
                                    </tr>
                                </tbody>
                            </table>

                            <div class="pagination-wrapper">
                                <div class="pagination-info">
                                    Showing <span id="startRecord">0</span> to <span id="endRecord">0</span> of <span id="totalRecords">0</span> entries
                                </div>
                                <div id="paginationControls" class="pagination-container"></div>
                            </div>
                        </div>

                    </div>
                </div>
            </div>
        </div>

        <div class="ward-modal-backdrop" id="wardModal">
            <div class="ward-modal-card">
                <div class="ward-modal-header">
                    <h3 id="wardModalTitle">Add New Ward</h3>
                    <button type="button" class="ward-modal-x" id="btnCloseWardModal" title="Close">&times;</button>
                </div>

                <div class="ward-modal-body">
                    <div class="ward-form-row">
                        <div class="ward-field-group">
                            <label for="txtWardName" class="ward-field-label">WARD NAME <span>*</span></label>
                            <input type="text" id="txtWardName" class="ward-input" placeholder="Enter ward name" maxlength="150" />
                        </div>
                        <div class="ward-field-group">
                            <label for="txtWardCode" class="ward-field-label">WARD CODE (SHORT NAME)</label>
                            <input type="text" id="txtWardCode" class="ward-input" placeholder="e.g., MAT, CAR, GEN" maxlength="50" />
                        </div>
                    </div>

                    <div class="ward-form-row-three">
                        <div class="ward-field-group">
                            <label for="txtWardType" class="ward-field-label">WARD TYPE (DESCRIPTION)</label>
                            <input type="text" id="txtWardType" class="ward-input" placeholder="Enter ward description" maxlength="250" />
                        </div>
                        <div class="ward-field-group">
                            <span class="ward-field-label">ACTIVE</span>
                            <div class="ward-toggle-wrap">
                                <label class="ward-toggle-switch">
                                    <input type="checkbox" id="chkWardActive" checked="checked" />
                                    <span class="ward-toggle-slider"></span>
                                </label>
                            </div>
                        </div>
                    </div>

                    <div class="ward-field-group">
                        <span class="ward-field-label">FLOORS</span>
                        <div class="ward-multiselect-box">
                            <button type="button" class="ward-multiselect-trigger" id="btnFloorDropdown">
                                <span id="txtFloorSummary">Select Floors</span>
                                <span class="dropdown-caret">&#9662;</span>
                            </button>
                            <div class="ward-multiselect-menu" id="floorDropdownMenu"></div>
                        </div>
                    </div>

                    <div class="ward-field-group">
                        <span class="ward-field-label">LOCATIONS</span>
                        <div class="ward-multiselect-box">
                            <button type="button" class="ward-multiselect-trigger" id="btnLocationDropdown">
                                <span id="txtLocationSummary">Select Locations</span>
                                <span class="dropdown-caret">&#9662;</span>
                            </button>
                            <div class="ward-multiselect-menu" id="locationDropdownMenu"></div>
                        </div>
                    </div>
                </div>

                <div class="ward-modal-footer">
                    <button type="button" class="btn-ward-close" id="btnCancelWardModal">Close</button>
                    <button type="button" class="btn-ward-save" id="btnSaveWard" onclick="submitWard();">Save Ward</button>
                    <button type="button" class="btn-ward-delete" id="btnDeleteWard">Delete</button>
                </div>
            </div>
        </div>

        <div class="modal fade" id="modalSuccess" tabindex="-1" aria-hidden="true">
            <div class="modal-dialog modal-dialog-centered modal-md">
                <div class="modal-content">
                    <div class="modal-header">
                        <h5 class="modal-title">Success</h5>
                        <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close">
                            <img src="../images/close-white.svg" alt="Close">
                        </button>
                    </div>
                    <div class="modal-body">
                        <div class="row">
                            <div class="col-md-12">
                                <div class="mb-3 text-center">
                                    <img src="../images/icon-success.gif" alt="Icon Success">
                                    <div class="mb-3 text-center">
                                        <span id="LBLRequestResult"></span>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>

        <div class="dash-toast-notification" id="dashToastNotification">
            <i class="fas fa-check-circle"></i>
            <span id="dashToastMessage"></span>
            <button type="button" class="toast-close" onclick="HideDashToast();">&times;</button>
        </div>

        <script src="../js/bootstrap.bundle.min.js"></script>
        <script src="../js/jquery.sumoselect.min.js"></script>
        <script src="../js/style.js"></script>
    </form>
</body>
</html>